using System.Data;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/finance")]
[Authorize(Roles = "Admin")]
public class FinanceController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public FinanceController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? CurrentUserId()
    {
        var value = User.FindFirst("sub")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> IsActiveAdminAsync()
    {
        var id = CurrentUserId();

        if (!id.HasValue) return false;

        return await _db.Users.AnyAsync(x =>
            x.Id == id.Value && x.IsActive &&
            x.UserRoles.Any(r => r.Role.Name == "Admin"));
    }

    private async Task<IActionResult?> CheckAdminAsync()
    {
        return await IsActiveAdminAsync() ? null : Forbid();
    }

    private async Task WriteAuditAsync(
        string action,
        string entityType,
        long entityId,
        string details)
    {
        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = action,
            EntityType = entityType,
            EntityId = entityId.ToString(),
            Details = details,
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();
    }

    private static decimal PaidAmount(Invoice invoice)
    {
        return invoice.Payments
            .Where(x => x.Status == "Recorded")
            .Sum(x => x.Amount);
    }

    private static string EffectiveStatus(Invoice invoice, DateTime now)
    {
        if (invoice.Status == "Draft" || invoice.Status == "Cancelled")
            return invoice.Status;

        var paid = PaidAmount(invoice);

        if (paid >= invoice.TotalAmount)
            return "Paid";

        if (paid > 0)
            return "PartiallyPaid";

        if (invoice.DueDateUtc < now)
            return "Overdue";

        return "Issued";
    }

    private sealed record PaymentItemDto(
        long Id,
        decimal Amount,
        DateTime PaymentDateUtc,
        string PaymentMethod,
        string? ReferenceNumber,
        string Status);

    private sealed record InvoiceItemDto(
        long Id,
        string InvoiceNumber,
        long CustomerId,
        string? CustomerName,
        long? ShipmentId,
        string? TrackingNumber,
        DateTime IssueDateUtc,
        DateTime DueDateUtc,
        decimal Subtotal,
        decimal TaxAmount,
        decimal TotalAmount,
        decimal AmountPaid,
        decimal OutstandingAmount,
        string Status,
        string? Notes,
        DateTime CreatedAtUtc,
        DateTime? UpdatedAtUtc,
        IEnumerable<PaymentItemDto> Payments);

    private static InvoiceItemDto InvoiceResponse(Invoice invoice, DateTime now)
    {
        var paid = PaidAmount(invoice);

        return new InvoiceItemDto(
            invoice.Id,
            invoice.InvoiceNumber,
            invoice.CustomerId,
            invoice.Customer?.CompanyName,
            invoice.ShipmentId,
            invoice.Shipment?.TrackingNumber,
            invoice.IssueDateUtc,
            invoice.DueDateUtc,
            invoice.Subtotal,
            invoice.TaxAmount,
            invoice.TotalAmount,
            paid,
            Math.Max(0, invoice.TotalAmount - paid),
            EffectiveStatus(invoice, now),
            invoice.Notes,
            invoice.CreatedAtUtc,
            invoice.UpdatedAtUtc,
            invoice.Payments
                .OrderByDescending(x => x.PaymentDateUtc)
                .Select(x => new PaymentItemDto(
                    x.Id,
                    x.Amount,
                    x.PaymentDateUtc,
                    x.PaymentMethod,
                    x.ReferenceNumber,
                    x.Status)));
    }

    [HttpGet("summary")]
    public async Task<IActionResult> Summary()
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var now = DateTime.UtcNow;

        var invoices = await _db.Invoices
            .AsNoTracking()
            .Include(x => x.Payments)
            .ToListAsync();

        var expenses = await _db.Expenses
            .AsNoTracking()
            .ToListAsync();

        var issuedInvoices = invoices
            .Where(x => x.Status != "Draft" && x.Status != "Cancelled")
            .ToList();

        var totalInvoiced = issuedInvoices.Sum(x => x.TotalAmount);
        var totalCollected = issuedInvoices.Sum(PaidAmount);
        var totalOutstanding = issuedInvoices.Sum(x =>
            Math.Max(0, x.TotalAmount - PaidAmount(x)));

        var totalExpenses = expenses.Sum(x => x.Amount);

        return Ok(new
        {
            generatedAtUtc = now,
            invoices = new
            {
                total = invoices.Count,
                drafts = invoices.Count(x => x.Status == "Draft"),
                issued = issuedInvoices.Count(x =>
                    EffectiveStatus(x, now) == "Issued"),
                partiallyPaid = issuedInvoices.Count(x =>
                    EffectiveStatus(x, now) == "PartiallyPaid"),
                paid = issuedInvoices.Count(x =>
                    EffectiveStatus(x, now) == "Paid"),
                overdue = issuedInvoices.Count(x =>
                    EffectiveStatus(x, now) == "Overdue"),
                cancelled = invoices.Count(x => x.Status == "Cancelled")
            },
            totalInvoiced,
            totalCollected,
            totalOutstanding,
            totalExpenses,
            netRecordedCashPosition = totalCollected - totalExpenses
        });
    }

    [HttpGet("customers")]
    public async Task<IActionResult> Customers()
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var customers = await _db.Customers
            .AsNoTracking()
            .Where(x => x.IsActive)
            .OrderBy(x => x.CompanyName)
            .Select(x => new
            {
                x.Id,
                x.CompanyName,
                x.ContactName,
                x.Email
            })
            .ToListAsync();

        return Ok(customers);
    }

    [HttpGet("invoices")]
    public async Task<IActionResult> GetInvoices(
        [FromQuery] string? status,
        [FromQuery] string? search)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var invoices = await _db.Invoices
            .AsNoTracking()
            .Include(x => x.Customer)
            .Include(x => x.Shipment)
            .Include(x => x.Payments)
            .OrderByDescending(x => x.CreatedAtUtc)
            .ToListAsync();

        var now = DateTime.UtcNow;
        var result = invoices
            .Select(x => InvoiceResponse(x, now))
            .ToList();

        if (!string.IsNullOrWhiteSpace(status))
        {
            result = result
                .Where(x => string.Equals(
                    x.Status,
                    status.Trim(),
                    StringComparison.OrdinalIgnoreCase))
                .ToList();
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();

            result = result
                .Where(x =>
                    x.InvoiceNumber.Contains(term, StringComparison.OrdinalIgnoreCase) ||
                    (x.CustomerName ?? "").Contains(term, StringComparison.OrdinalIgnoreCase))
                .ToList();
        }

        return Ok(new { items = result, total = result.Count });
    }

    [HttpGet("invoices/{id:long}")]
    public async Task<IActionResult> GetInvoice(long id)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var invoice = await _db.Invoices
            .AsNoTracking()
            .Include(x => x.Customer)
            .Include(x => x.Shipment)
            .Include(x => x.Payments)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (invoice == null) return NotFound();

        return Ok(InvoiceResponse(invoice, DateTime.UtcNow));
    }

    [HttpPost("invoices")]
    public async Task<IActionResult> CreateInvoice(CreateInvoiceRequest request)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        if (request.CustomerId <= 0 ||
            request.Subtotal < 0 ||
            request.TaxAmount < 0 ||
            request.Subtotal + request.TaxAmount <= 0)
            return BadRequest(new { message = "Enter a valid customer and positive invoice amount." });

        if (request.DueDateUtc.Date < DateTime.UtcNow.Date)
            return BadRequest(new { message = "Due date cannot be in the past." });

        var customerExists = await _db.Customers.AnyAsync(x =>
            x.Id == request.CustomerId && x.IsActive);

        if (!customerExists)
            return BadRequest(new { message = "Selected customer does not exist or is inactive." });

        if (request.ShipmentId.HasValue)
        {
            var shipmentExists = await _db.Shipments.AnyAsync(x =>
                x.Id == request.ShipmentId.Value &&
                x.CustomerId == request.CustomerId);

            if (!shipmentExists)
                return BadRequest(new { message = "Shipment does not belong to the selected customer." });
        }

        var invoice = new Invoice
        {
            InvoiceNumber = $"QUB-{DateTime.UtcNow:yyyyMMddHHmmss}-{Guid.NewGuid().ToString("N")[..6].ToUpperInvariant()}",
            CustomerId = request.CustomerId,
            ShipmentId = request.ShipmentId,
            IssueDateUtc = DateTime.UtcNow,
            DueDateUtc = request.DueDateUtc,
            Subtotal = decimal.Round(request.Subtotal, 2),
            TaxAmount = decimal.Round(request.TaxAmount, 2),
            TotalAmount = decimal.Round(request.Subtotal + request.TaxAmount, 2),
            Status = "Draft",
            Notes = request.Notes?.Trim(),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.Invoices.Add(invoice);
        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "InvoiceCreated",
            "Invoice",
            invoice.Id,
            $"Draft invoice {invoice.InvoiceNumber} created.");

        return CreatedAtAction(
            nameof(GetInvoice),
            new { id = invoice.Id },
            new { id = invoice.Id, invoice.InvoiceNumber, invoice.Status });
    }

    [HttpPut("invoices/{id:long}")]
    public async Task<IActionResult> UpdateInvoice(
        long id,
        UpdateInvoiceRequest request)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var invoice = await _db.Invoices.FindAsync(id);
        if (invoice == null) return NotFound();

        if (invoice.Status != "Draft")
            return BadRequest(new { message = "Only draft invoices can be edited." });

        if (request.Subtotal < 0 || request.TaxAmount < 0 ||
            request.Subtotal + request.TaxAmount <= 0)
            return BadRequest(new { message = "Invoice amount must be positive." });

        if (request.DueDateUtc.Date < DateTime.UtcNow.Date)
            return BadRequest(new { message = "Due date cannot be in the past." });

        if (request.ShipmentId.HasValue)
        {
            var shipmentExists = await _db.Shipments.AnyAsync(x =>
                x.Id == request.ShipmentId.Value &&
                x.CustomerId == invoice.CustomerId);

            if (!shipmentExists)
                return BadRequest(new { message = "Shipment does not belong to the invoice customer." });
        }

        invoice.ShipmentId = request.ShipmentId;
        invoice.DueDateUtc = request.DueDateUtc;
        invoice.Subtotal = decimal.Round(request.Subtotal, 2);
        invoice.TaxAmount = decimal.Round(request.TaxAmount, 2);
        invoice.TotalAmount = decimal.Round(request.Subtotal + request.TaxAmount, 2);
        invoice.Notes = request.Notes?.Trim();
        invoice.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "InvoiceUpdated",
            "Invoice",
            invoice.Id,
            $"Draft invoice {invoice.InvoiceNumber} updated.");

        return Ok(new { message = "Draft invoice updated." });
    }

    [HttpPost("invoices/{id:long}/issue")]
    public async Task<IActionResult> IssueInvoice(long id)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var invoice = await _db.Invoices.FindAsync(id);
        if (invoice == null) return NotFound();

        if (invoice.Status != "Draft")
            return BadRequest(new { message = "Only draft invoices can be issued." });

        invoice.Status = "Issued";
        invoice.IssueDateUtc = DateTime.UtcNow;
        invoice.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "InvoiceIssued",
            "Invoice",
            invoice.Id,
            $"Invoice {invoice.InvoiceNumber} issued.");

        return Ok(new { message = "Invoice issued successfully." });
    }

    [HttpPost("invoices/{id:long}/cancel")]
    public async Task<IActionResult> CancelInvoice(long id)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var invoice = await _db.Invoices
            .Include(x => x.Payments)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (invoice == null) return NotFound();

        if (invoice.Status == "Cancelled")
            return BadRequest(new { message = "Invoice is already cancelled." });

        if (PaidAmount(invoice) > 0)
            return BadRequest(new { message = "An invoice with recorded payments cannot be cancelled. Void its payments first." });

        invoice.Status = "Cancelled";
        invoice.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "InvoiceCancelled",
            "Invoice",
            invoice.Id,
            $"Invoice {invoice.InvoiceNumber} cancelled.");

        return Ok(new { message = "Invoice cancelled." });
    }

    [HttpPost("invoices/{id:long}/payments")]
    public async Task<IActionResult> RecordPayment(
        long id,
        CreatePaymentRequest request)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        if (request.Amount <= 0)
            return BadRequest(new { message = "Payment amount must be greater than zero." });

        if (string.IsNullOrWhiteSpace(request.PaymentMethod))
            return BadRequest(new { message = "Payment method is required." });

        await using var transaction = await _db.Database.BeginTransactionAsync(
            IsolationLevel.Serializable);

        var invoice = await _db.Invoices
            .Include(x => x.Payments)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (invoice == null) return NotFound();

        if (invoice.Status == "Draft" || invoice.Status == "Cancelled")
            return BadRequest(new { message = "Payments are not allowed for draft or cancelled invoices." });

        var paid = PaidAmount(invoice);
        var outstanding = invoice.TotalAmount - paid;
        var amount = decimal.Round(request.Amount, 2);

        if (amount > outstanding)
            return BadRequest(new { message = $"Payment exceeds the outstanding balance of {outstanding:0.00}." });

        var payment = new Payment
        {
            InvoiceId = invoice.Id,
            Amount = amount,
            PaymentDateUtc = request.PaymentDateUtc ?? DateTime.UtcNow,
            PaymentMethod = request.PaymentMethod.Trim(),
            ReferenceNumber = request.ReferenceNumber?.Trim(),
            Status = "Recorded",
            CreatedByUserId = CurrentUserId(),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.Payments.Add(payment);
        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "PaymentRecorded",
            "Payment",
            payment.Id,
            $"Payment {payment.Amount:0.00} recorded for invoice {invoice.InvoiceNumber}.");

        await transaction.CommitAsync();

        return Ok(new
        {
            payment.Id,
            payment.Amount,
            payment.Status,
            outstandingAmount = outstanding - amount
        });
    }

    [HttpPost("payments/{id:long}/void")]
    public async Task<IActionResult> VoidPayment(long id)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var payment = await _db.Payments
            .Include(x => x.Invoice)
            .ThenInclude(x => x.Payments)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (payment == null) return NotFound();

        if (payment.Status != "Recorded")
            return BadRequest(new { message = "Only recorded payments can be voided." });

        payment.Status = "Voided";
        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "PaymentVoided",
            "Payment",
            payment.Id,
            $"Payment for invoice {payment.Invoice.InvoiceNumber} voided.");

        return Ok(new { message = "Payment voided." });
    }

    [HttpGet("expenses")]
    public async Task<IActionResult> GetExpenses(
        [FromQuery] string? category)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var query = _db.Expenses
            .AsNoTracking()
            .Include(x => x.Shipment)
            .Include(x => x.Vehicle)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(category))
            query = query.Where(x => x.Category == category);

        var expenses = await query
            .OrderByDescending(x => x.ExpenseDateUtc)
            .Select(x => new
            {
                x.Id,
                x.Category,
                x.Description,
                x.Amount,
                x.ExpenseDateUtc,
                x.Vendor,
                x.ReferenceNumber,
                x.Notes,
                x.ShipmentId,
                trackingNumber = x.Shipment != null ? x.Shipment.TrackingNumber : null,
                x.VehicleId,
                vehicleNumber = x.Vehicle != null ? x.Vehicle.RegistrationNumber : null,
                x.CreatedAtUtc
            })
            .ToListAsync();

        return Ok(new { items = expenses, total = expenses.Count });
    }

    [HttpGet("expenses/{id:long}")]
    public async Task<IActionResult> GetExpense(long id)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var expense = await _db.Expenses
            .AsNoTracking()
            .Include(x => x.Shipment)
            .Include(x => x.Vehicle)
            .Where(x => x.Id == id)
            .Select(x => new
            {
                x.Id,
                x.Category,
                x.Description,
                x.Amount,
                x.ExpenseDateUtc,
                x.Vendor,
                x.ReferenceNumber,
                x.Notes,
                x.ShipmentId,
                trackingNumber = x.Shipment != null ? x.Shipment.TrackingNumber : null,
                x.VehicleId,
                vehicleNumber = x.Vehicle != null ? x.Vehicle.RegistrationNumber : null,
                x.CreatedAtUtc
            })
            .FirstOrDefaultAsync();

        if (expense == null) return NotFound();

        return Ok(expense);
    }

    [HttpPost("expenses")]
    public async Task<IActionResult> CreateExpense(CreateExpenseRequest request)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        if (string.IsNullOrWhiteSpace(request.Category) ||
            string.IsNullOrWhiteSpace(request.Description) ||
            request.Amount <= 0)
            return BadRequest(new { message = "Category, description and a positive amount are required." });

        if (request.ShipmentId.HasValue &&
            !await _db.Shipments.AnyAsync(x => x.Id == request.ShipmentId.Value))
            return BadRequest(new { message = "Shipment not found." });

        if (request.VehicleId.HasValue &&
            !await _db.Vehicles.AnyAsync(x => x.Id == request.VehicleId.Value))
            return BadRequest(new { message = "Vehicle not found." });

        var expense = new Expense
        {
            Category = request.Category.Trim(),
            Description = request.Description.Trim(),
            Amount = decimal.Round(request.Amount, 2),
            ExpenseDateUtc = request.ExpenseDateUtc ?? DateTime.UtcNow,
            Vendor = request.Vendor?.Trim(),
            ReferenceNumber = request.ReferenceNumber?.Trim(),
            Notes = request.Notes?.Trim(),
            ShipmentId = request.ShipmentId,
            VehicleId = request.VehicleId,
            CreatedByUserId = CurrentUserId(),
            CreatedAtUtc = DateTime.UtcNow
        };

        _db.Expenses.Add(expense);
        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "ExpenseCreated",
            "Expense",
            expense.Id,
            $"Expense {expense.Amount:0.00} recorded: {expense.Description}.");

        return CreatedAtAction(
            nameof(GetExpense),
            new { id = expense.Id },
            new { expense.Id, expense.Amount, expense.Category });
    }

    [HttpPut("expenses/{id:long}")]
    public async Task<IActionResult> UpdateExpense(
        long id,
        UpdateExpenseRequest request)
    {
        var denied = await CheckAdminAsync();
        if (denied != null) return denied;

        var expense = await _db.Expenses.FindAsync(id);
        if (expense == null) return NotFound();

        if (string.IsNullOrWhiteSpace(request.Category) ||
            string.IsNullOrWhiteSpace(request.Description) ||
            request.Amount <= 0)
            return BadRequest(new { message = "Category, description and a positive amount are required." });

        if (request.ShipmentId.HasValue &&
            !await _db.Shipments.AnyAsync(x => x.Id == request.ShipmentId.Value))
            return BadRequest(new { message = "Shipment not found." });

        if (request.VehicleId.HasValue &&
            !await _db.Vehicles.AnyAsync(x => x.Id == request.VehicleId.Value))
            return BadRequest(new { message = "Vehicle not found." });

        expense.Category = request.Category.Trim();
        expense.Description = request.Description.Trim();
        expense.Amount = decimal.Round(request.Amount, 2);
        expense.ExpenseDateUtc = request.ExpenseDateUtc;
        expense.Vendor = request.Vendor?.Trim();
        expense.ReferenceNumber = request.ReferenceNumber?.Trim();
        expense.Notes = request.Notes?.Trim();
        expense.ShipmentId = request.ShipmentId;
        expense.VehicleId = request.VehicleId;
        expense.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        await WriteAuditAsync(
            "ExpenseUpdated",
            "Expense",
            expense.Id,
            $"Expense updated: {expense.Description}.");

        return Ok(new { message = "Expense updated." });
    }
}

public record CreateInvoiceRequest(
    long CustomerId,
    long? ShipmentId,
    DateTime DueDateUtc,
    decimal Subtotal,
    decimal TaxAmount,
    string? Notes);

public record UpdateInvoiceRequest(
    long? ShipmentId,
    DateTime DueDateUtc,
    decimal Subtotal,
    decimal TaxAmount,
    string? Notes);

public record CreatePaymentRequest(
    decimal Amount,
    string PaymentMethod,
    DateTime? PaymentDateUtc,
    string? ReferenceNumber);

public record CreateExpenseRequest(
    string Category,
    string Description,
    decimal Amount,
    DateTime? ExpenseDateUtc,
    string? Vendor,
    string? ReferenceNumber,
    string? Notes,
    long? ShipmentId,
    long? VehicleId);

public record UpdateExpenseRequest(
    string Category,
    string Description,
    decimal Amount,
    DateTime ExpenseDateUtc,
    string? Vendor,
    string? ReferenceNumber,
    string? Notes,
    long? ShipmentId,
    long? VehicleId);
