using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Qubriq.API.Data;
using Qubriq.API.Models;

namespace Qubriq.API.Controllers;

[ApiController]
[Route("api/support/conversations")]
[Authorize(Roles = "Admin,OperationsDispatcher")]
public class SupportConversationsController : ControllerBase
{
    private readonly QubriqDbContext _db;

    public SupportConversationsController(QubriqDbContext db)
    {
        _db = db;
    }

    private long? CurrentUserId()
    {
        var value = User.FindFirstValue("sub")
                    ?? User.FindFirstValue(ClaimTypes.NameIdentifier);

        return long.TryParse(value, out var id) ? id : null;
    }

    private async Task<bool> IsActiveUser()
    {
        var id = CurrentUserId();
        return id.HasValue &&
               await _db.Users.AnyAsync(x => x.Id == id.Value && x.IsActive);
    }

    private async Task<bool> IsStaffUser(long userId)
    {
        return await (
            from ur in _db.UserRoles
            join role in _db.Roles on ur.RoleId equals role.Id
            where ur.UserId == userId
                  && (role.Name == "Admin" || role.Name == "OperationsDispatcher")
            select ur.UserId
        ).AnyAsync();
    }

    private async Task<bool> ValidReferences(long? customerId, long? shipmentId)
    {
        if (customerId.HasValue &&
            !await _db.Customers.AnyAsync(x => x.Id == customerId.Value))
            return false;

        if (shipmentId.HasValue &&
            !await _db.Shipments.AnyAsync(x =>
                x.Id == shipmentId.Value &&
                (!customerId.HasValue || x.CustomerId == customerId.Value)))
            return false;

        return true;
    }

    private IQueryable<SupportConversation> ConversationQuery()
    {
        return _db.SupportConversations
            .Include(x => x.Customer)
            .Include(x => x.Shipment)
            .Include(x => x.AssignedToUser);
    }

    private static object ToConversationResponse(SupportConversation x)
    {
        return new
        {
            x.Id,
            x.CustomerId,
            customerName = x.Customer?.CompanyName,
            x.ShipmentId,
            trackingNumber = x.Shipment?.TrackingNumber,
            x.AssignedToUserId,
            assignedTo = x.AssignedToUser?.FullName,
            x.ContactName,
            x.PhoneNumber,
            x.Subject,
            x.Channel,
            x.Status,
            x.CreatedAtUtc,
            x.UpdatedAtUtc,
            x.LastMessageAtUtc
        };
    }

    [HttpGet("staff")]
    public async Task<IActionResult> GetStaff()
    {
        if (!await IsActiveUser())
            return Forbid();

        var staff = await (
            from ur in _db.UserRoles
            join role in _db.Roles on ur.RoleId equals role.Id
            join user in _db.Users on ur.UserId equals user.Id
            where user.IsActive && (role.Name == "Admin" || role.Name == "OperationsDispatcher")
            orderby user.FullName
            select new
            {
                user.Id,
                user.FullName,
                user.Email,
                role = role.Name
            }
        ).Distinct().ToListAsync();

        return Ok(staff);
    }

    [HttpGet]
    public async Task<IActionResult> GetAll(
        [FromQuery] string? status,
        [FromQuery] string? search)
    {
        if (!await IsActiveUser())
            return Forbid();

        var query = ConversationQuery();

        if (!string.IsNullOrWhiteSpace(status) &&
            !status.Equals("All", StringComparison.OrdinalIgnoreCase))
        {
            query = query.Where(x => x.Status == status);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(x =>
                x.ContactName.Contains(term) ||
                x.PhoneNumber.Contains(term) ||
                x.Subject.Contains(term) ||
                (x.Shipment != null &&
                 x.Shipment.TrackingNumber.Contains(term)));
        }

        var items = await query
            .OrderByDescending(x => x.LastMessageAtUtc ?? x.CreatedAtUtc)
            .Select(x => new
            {
                x.Id,
                x.CustomerId,
                customerName = x.Customer != null ? x.Customer.CompanyName : null,
                x.ShipmentId,
                trackingNumber = x.Shipment != null ? x.Shipment.TrackingNumber : null,
                x.AssignedToUserId,
                assignedTo = x.AssignedToUser != null ? x.AssignedToUser.FullName : null,
                x.ContactName,
                x.PhoneNumber,
                x.Subject,
                x.Channel,
                x.Status,
                x.CreatedAtUtc,
                x.UpdatedAtUtc,
                x.LastMessageAtUtc,
                messageCount = x.Messages.Count
            })
            .ToListAsync();

        return Ok(new
        {
            total = items.Count,
            open = items.Count(x => x.Status == "Open"),
            pending = items.Count(x => x.Status == "Pending"),
            resolved = items.Count(x => x.Status == "Resolved"),
            items
        });
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> GetById(long id)
    {
        if (!await IsActiveUser())
            return Forbid();

        var conversation = await ConversationQuery()
            .Include(x => x.Messages)
                .ThenInclude(x => x.CreatedByUser)
            .FirstOrDefaultAsync(x => x.Id == id);

        if (conversation == null)
            return NotFound();

        return Ok(new
        {
            conversation = ToConversationResponse(conversation),
            messages = conversation.Messages
                .OrderBy(x => x.CreatedAtUtc)
                .Select(x => new
                {
                    x.Id,
                    x.ConversationId,
                    x.CreatedByUserId,
                    createdBy = x.CreatedByUser?.FullName,
                    x.Direction,
                    x.MessageType,
                    x.Content,
                    x.DeliveryStatus,
                    x.ExternalMessageId,
                    x.CreatedAtUtc,
                    x.SentAtUtc
                })
        });
    }

    public class CreateConversationRequest
    {
        public long? CustomerId { get; set; }
        public long? ShipmentId { get; set; }
        public string ContactName { get; set; } = string.Empty;
        public string PhoneNumber { get; set; } = string.Empty;
        public string Subject { get; set; } = string.Empty;
        public string Channel { get; set; } = "Internal";
    }

    [HttpPost]
    public async Task<IActionResult> Create(
        [FromBody] CreateConversationRequest request)
    {
        if (!await IsActiveUser())
            return Forbid();

        if (string.IsNullOrWhiteSpace(request.ContactName) ||
            string.IsNullOrWhiteSpace(request.PhoneNumber) ||
            string.IsNullOrWhiteSpace(request.Subject))
            return BadRequest(new { message = "Contact name, phone number and subject are required." });

        if (request.ContactName.Length > 150 ||
            request.PhoneNumber.Length > 30 ||
            request.Subject.Length > 200)
            return BadRequest(new { message = "One or more fields exceed the allowed length." });

        if (request.Channel != "Internal" && request.Channel != "WhatsApp")
            return BadRequest(new { message = "Channel must be Internal or WhatsApp." });

        if (!await ValidReferences(request.CustomerId, request.ShipmentId))
            return BadRequest(new { message = "The selected customer or shipment is invalid." });

        var now = DateTime.UtcNow;

        var conversation = new SupportConversation
        {
            CustomerId = request.CustomerId,
            ShipmentId = request.ShipmentId,
            ContactName = request.ContactName.Trim(),
            PhoneNumber = request.PhoneNumber.Trim(),
            Subject = request.Subject.Trim(),
            Channel = request.Channel,
            Status = "Open",
            CreatedAtUtc = now,
            UpdatedAtUtc = now
        };

        _db.SupportConversations.Add(conversation);
        await _db.SaveChangesAsync();

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "SUPPORT_CONVERSATION_CREATED",
            EntityType = "SupportConversation",
            EntityId = conversation.Id.ToString(),
            Details = $"Created support conversation: {conversation.Subject}",
            CreatedAtUtc = now
        });

        await _db.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetById),
            new { id = conversation.Id },
            new { conversation.Id, message = "Conversation created." });
    }

    public class AssignConversationRequest
    {
        public long? AssignedToUserId { get; set; }
    }

    [HttpPut("{id:long}/assign")]
    public async Task<IActionResult> Assign(
        long id,
        [FromBody] AssignConversationRequest request)
    {
        if (!await IsActiveUser())
            return Forbid();

        var conversation = await _db.SupportConversations
            .FirstOrDefaultAsync(x => x.Id == id);

        if (conversation == null)
            return NotFound();

        if (request.AssignedToUserId.HasValue)
        {
            if (!await IsActiveUserById(request.AssignedToUserId.Value) ||
                !await IsStaffUser(request.AssignedToUserId.Value))
                return BadRequest(new { message = "Assignee must be an active Admin or Operations & Dispatcher user." });
        }

        conversation.AssignedToUserId = request.AssignedToUserId;
        conversation.UpdatedAtUtc = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            conversation.Id,
            conversation.AssignedToUserId,
            message = "Conversation assignment updated."
        });
    }

    private async Task<bool> IsActiveUserById(long userId)
    {
        return await _db.Users.AnyAsync(x => x.Id == userId && x.IsActive);
    }

    public class CreateMessageRequest
    {
        public string Content { get; set; } = string.Empty;
    }

    [HttpPost("{id:long}/messages")]
    public async Task<IActionResult> AddDraftMessage(
        long id,
        [FromBody] CreateMessageRequest request)
    {
        if (!await IsActiveUser())
            return Forbid();

        if (string.IsNullOrWhiteSpace(request.Content))
            return BadRequest(new { message = "Message content is required." });

        if (request.Content.Length > 10000)
            return BadRequest(new { message = "Message cannot exceed 10000 characters." });

        var conversation = await _db.SupportConversations
            .FirstOrDefaultAsync(x => x.Id == id);

        if (conversation == null)
            return NotFound();

        if (conversation.Status == "Resolved")
            return BadRequest(new { message = "Cannot add a message to a resolved conversation." });

        var now = DateTime.UtcNow;

        var message = new SupportMessage
        {
            ConversationId = id,
            CreatedByUserId = CurrentUserId(),
            Direction = "Outgoing",
            MessageType = "Text",
            Content = request.Content.Trim(),
            DeliveryStatus = "Draft",
            CreatedAtUtc = now
        };

        _db.SupportMessages.Add(message);
        conversation.LastMessageAtUtc = now;
        conversation.UpdatedAtUtc = now;

        await _db.SaveChangesAsync();

        return Ok(new
        {
            message.Id,
            message.ConversationId,
            message.Content,
            message.Direction,
            message.DeliveryStatus,
            message.CreatedAtUtc,
            message = "Reply saved as draft. It has not been sent through WhatsApp."
        });
    }

    public class UpdateStatusRequest
    {
        public string Status { get; set; } = string.Empty;
    }

    [HttpPut("{id:long}/status")]
    public async Task<IActionResult> UpdateStatus(
        long id,
        [FromBody] UpdateStatusRequest request)
    {
        if (!await IsActiveUser())
            return Forbid();

        var allowed = new[] { "Open", "Pending", "Resolved" };

        if (!allowed.Contains(request.Status))
            return BadRequest(new { message = "Status must be Open, Pending or Resolved." });

        var conversation = await _db.SupportConversations
            .FirstOrDefaultAsync(x => x.Id == id);

        if (conversation == null)
            return NotFound();

        conversation.Status = request.Status;
        conversation.UpdatedAtUtc = DateTime.UtcNow;

        _db.AuditLogs.Add(new AuditLog
        {
            UserId = CurrentUserId(),
            Action = "SUPPORT_CONVERSATION_STATUS_CHANGED",
            EntityType = "SupportConversation",
            EntityId = id.ToString(),
            Details = $"Conversation status changed to {request.Status}.",
            CreatedAtUtc = DateTime.UtcNow
        });

        await _db.SaveChangesAsync();

        return Ok(new
        {
            conversation.Id,
            conversation.Status,
            message = "Conversation status updated."
        });
    }
}
