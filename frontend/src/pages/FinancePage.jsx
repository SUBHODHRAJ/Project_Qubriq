import { useCallback, useEffect, useState } from "react";
import { financeService } from "../services/financeService";
import { ConfirmDialog, SearchableSelect, useToast } from "../components/ui";
import "../styles/dashboard.css";
import "../styles/settings-workspace.css";

const money = value =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(value || 0));

const date = value =>
    value ? new Date(value).toLocaleDateString("en-IN") : "—";

function Metric({ label, value, note }) {
    return (
        <article className="dashboard-card finance-metric">
            <span>{label}</span>
            <strong>{value}</strong>
            {note && <small>{note}</small>}
        </article>
    );
}

function FinancePage() {
    const [activeSection, setActiveSection] = useState("overview");
    const [summary, setSummary] = useState(null);
    const [invoices, setInvoices] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("");
    const [selectedInvoice, setSelectedInvoice] = useState(null);
    const [confirmAction, setConfirmAction] = useState(null);
    const [confirmBusy, setConfirmBusy] = useState(false);
    const toast = useToast();

    const [invoiceForm, setInvoiceForm] = useState({
        customerId: "",
        shipmentId: "",
        dueDateUtc: "",
        subtotal: "",
        taxAmount: "0",
        notes: ""
    });

    const [paymentForm, setPaymentForm] = useState({
        amount: "",
        paymentMethod: "Bank Transfer",
        paymentDateUtc: new Date().toISOString().slice(0, 10),
        referenceNumber: ""
    });

    const [expenseForm, setExpenseForm] = useState({
        category: "Fuel",
        description: "",
        amount: "",
        expenseDateUtc: new Date().toISOString().slice(0, 10),
        vendor: "",
        referenceNumber: "",
        notes: "",
        shipmentId: "",
        vehicleId: ""
    });

    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const [summaryData, invoiceData, expenseData, customerData] =
                await Promise.all([
                    financeService.getSummary(),
                    financeService.getInvoices(statusFilter, search),
                    financeService.getExpenses(),
                    financeService.getCustomers()
                ]);

            setSummary(summaryData);
            setInvoices(invoiceData?.items || []);
            setExpenses(expenseData?.items || []);
            setCustomers(Array.isArray(customerData) ? customerData : []);
        } catch (err) {
            setError(err.message || "Unable to load finance records.");
        } finally {
            setLoading(false);
        }
    }, [statusFilter, search]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    async function perform(action, successMessage) {
        setError("");
        setMessage("");

        try {
            await action();
            setMessage(successMessage);
            setSelectedInvoice(null);
            await loadData();
            return true;
        } catch (err) {
            setError(err.message || "The operation could not be completed.");
            return false;
        }
    }

    async function createInvoice(event) {
        event.preventDefault();

        const ok = await perform(
            () => financeService.createInvoice({
                customerId: Number(invoiceForm.customerId),
                shipmentId: invoiceForm.shipmentId
                    ? Number(invoiceForm.shipmentId)
                    : null,
                dueDateUtc: new Date(`${invoiceForm.dueDateUtc}T23:59:59Z`).toISOString(),
                subtotal: Number(invoiceForm.subtotal),
                taxAmount: Number(invoiceForm.taxAmount || 0),
                notes: invoiceForm.notes || null
            }),
            "Draft invoice created successfully."
        );

        if (ok) {
            setInvoiceForm({
                customerId: "",
                shipmentId: "",
                dueDateUtc: "",
                subtotal: "",
                taxAmount: "0",
                notes: ""
            });
            setActiveSection("invoices");
        }
    }

    async function recordPayment(event) {
        event.preventDefault();
        if (!selectedInvoice) return;

        const ok = await perform(
            () => financeService.recordPayment(selectedInvoice.id, {
                amount: Number(paymentForm.amount),
                paymentMethod: paymentForm.paymentMethod,
                paymentDateUtc: new Date(
                    `${paymentForm.paymentDateUtc}T12:00:00Z`
                ).toISOString(),
                referenceNumber: paymentForm.referenceNumber || null
            }),
            "Payment recorded successfully."
        );

        if (ok) {
            setPaymentForm({
                amount: "",
                paymentMethod: "Bank Transfer",
                paymentDateUtc: new Date().toISOString().slice(0, 10),
                referenceNumber: ""
            });
        }
    }

    async function createExpense(event) {
        event.preventDefault();

        const ok = await perform(
            () => financeService.createExpense({
                category: expenseForm.category,
                description: expenseForm.description,
                amount: Number(expenseForm.amount),
                expenseDateUtc: new Date(
                    `${expenseForm.expenseDateUtc}T12:00:00Z`
                ).toISOString(),
                vendor: expenseForm.vendor || null,
                referenceNumber: expenseForm.referenceNumber || null,
                notes: expenseForm.notes || null,
                shipmentId: expenseForm.shipmentId
                    ? Number(expenseForm.shipmentId)
                    : null,
                vehicleId: expenseForm.vehicleId
                    ? Number(expenseForm.vehicleId)
                    : null
            }),
            "Expense recorded successfully."
        );

        if (ok) {
            setExpenseForm({
                category: "Fuel",
                description: "",
                amount: "",
                expenseDateUtc: new Date().toISOString().slice(0, 10),
                vendor: "",
                referenceNumber: "",
                notes: "",
                shipmentId: "",
                vehicleId: ""
            });
            setActiveSection("expenses");
        }
    }

    async function openInvoice(invoiceId) {
        try {
            const invoice = await financeService.getInvoice(invoiceId);
            setSelectedInvoice(invoice);
            setActiveSection("invoice-detail");
        } catch (err) {
            setError(err.message || "Unable to load invoice.");
        }
    }

    const sections = [
        { id: "overview", label: "Overview" },
        { id: "invoices", label: "Invoices" },
        { id: "create-invoice", label: "Create Invoice" },
        { id: "expenses", label: "Expenses" },
        { id: "create-expense", label: "Add Expense" }
    ];

    if (loading && !summary) {
        return <div className="dashboard-card finance-message">Loading financial records...</div>;
    }

    return (
        <section className="finance-workspace">
            <div className="settings-section-intro finance-heading">
                <div>
                    <span className="settings-eyebrow">FINANCIAL MANAGEMENT</span>
                    <h2>Finance Management</h2>
                    <p>Manage customer invoices, collections and logistics expenses.</p>
                </div>
                <button className="button-secondary" type="button" onClick={loadData}>
                    Refresh
                </button>
            </div>

            {error && <div className="finance-alert finance-alert-error" role="alert">{error}</div>}
            {message && <div className="finance-alert finance-alert-success" role="status">{message}</div>}

            <nav className="finance-nav">
                {sections.map(section => (
                    <button
                        key={section.id}
                        type="button"
                        className={activeSection === section.id ? "active" : ""}
                        onClick={() => {
                            setActiveSection(section.id);
                            setSelectedInvoice(null);
                            setError("");
                            setMessage("");
                        }}
                    >
                        {section.label}
                    </button>
                ))}
            </nav>

            {activeSection === "overview" && (
                <>
                    <div className="finance-metrics-grid">
                        <Metric label="Total Invoiced" value={money(summary?.totalInvoiced)} />
                        <Metric label="Total Collected" value={money(summary?.totalCollected)} />
                        <Metric label="Outstanding" value={money(summary?.totalOutstanding)} />
                        <Metric label="Total Expenses" value={money(summary?.totalExpenses)} />
                        <Metric
                            label="Net Cash Position"
                            value={money(summary?.netRecordedCashPosition)}
                            note="Collections minus recorded expenses"
                        />
                    </div>

                    <div className="finance-overview-grid">
                        <article className="dashboard-card finance-panel">
                            <h3>Invoice Status</h3>
                            {Object.entries(summary?.invoices || {}).map(([key, value]) => (
                                <div className="finance-summary-row" key={key}>
                                    <span>{key.replace(/([A-Z])/g, " $1")}</span>
                                    <strong>{value}</strong>
                                </div>
                            ))}
                        </article>

                        <article className="dashboard-card finance-panel">
                            <h3>Quick Actions</h3>
                            <button className="button-primary" onClick={() => setActiveSection("create-invoice")}>
                                Create Invoice
                            </button>
                            <button className="button-secondary" onClick={() => setActiveSection("create-expense")}>
                                Record Expense
                            </button>
                            <button className="button-secondary" onClick={() => setActiveSection("invoices")}>
                                View Invoices
                            </button>
                        </article>
                    </div>
                </>
            )}

            {activeSection === "invoices" && (
                <article className="dashboard-card finance-panel">
                    <div className="finance-list-heading">
                        <h3>Customer Invoices</h3>
                        <span>{invoices.length} records</span>
                    </div>

                    <div className="finance-filters">
                        <input
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            placeholder="Search invoice or customer..."
                        />
                        <select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
                            <option value="">All statuses</option>
                            {["Draft", "Issued", "PartiallyPaid", "Paid", "Overdue", "Cancelled"].map(x => (
                                <option key={x} value={x}>{x}</option>
                            ))}
                        </select>
                    </div>

                    <div className="settings-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Invoice</th>
                                    <th>Customer</th>
                                    <th>Due Date</th>
                                    <th>Total</th>
                                    <th>Outstanding</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {invoices.map(invoice => (
                                    <tr key={invoice.id}>
                                        <td>{invoice.invoiceNumber}</td>
                                        <td>{invoice.customerName || "—"}</td>
                                        <td>{date(invoice.dueDateUtc)}</td>
                                        <td>{money(invoice.totalAmount)}</td>
                                        <td>{money(invoice.outstandingAmount)}</td>
                                        <td><span className={`finance-status status-${invoice.status?.toLowerCase()}`}>{invoice.status}</span></td>
                                        <td>
                                            <div className="finance-actions">
                                                <button onClick={() => openInvoice(invoice.id)}>View</button>
                                                {invoice.status === "Draft" && (
                                                    <button onClick={() => perform(
                                                        () => financeService.issueInvoice(invoice.id),
                                                        "Invoice issued."
                                                    )}>Issue</button>
                                                )}
                                                {invoice.status !== "Cancelled" && invoice.amountPaid === 0 && (
                                                    <button className="danger" onClick={() => setConfirmAction({
                                                        title: "Cancel Invoice",
                                                        message: `Cancel invoice ${invoice.invoiceNumber}?`,
                                                        confirmLabel: "Cancel Invoice",
                                                        run: () => perform(
                                                            () => financeService.cancelInvoice(invoice.id),
                                                            "Invoice cancelled."
                                                        )
                                                    })}>Cancel</button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                                {invoices.length === 0 && (
                                    <tr><td colSpan="7" className="finance-empty">No invoices found.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </article>
            )}

            {activeSection === "create-invoice" && (
                <article className="dashboard-card finance-panel">
                    <h3>Create Customer Invoice</h3>
                    <form className="finance-form" onSubmit={createInvoice}>
                        <label>
                            Customer *
                            <SearchableSelect
                                required
                                ariaLabel="Select invoice customer"
                                placeholder="Search customer by name or email..."
                                value={invoiceForm.customerId}
                                onChange={(val) => setInvoiceForm({ ...invoiceForm, customerId: val })}
                                options={customers.map(customer => ({
                                    value: String(customer.id),
                                    label: customer.companyName,
                                    sublabel: customer.email || `ID #${customer.id}`
                                }))}
                            />
                        </label>

                        <label>
                            Shipment ID (optional)
                            <input type="number" min="1" value={invoiceForm.shipmentId}
                                onChange={e => setInvoiceForm({ ...invoiceForm, shipmentId: e.target.value })}
                                placeholder="Enter shipment ID" />
                        </label>

                        <label>
                            Due Date *
                            <input type="date" required min={new Date().toISOString().slice(0, 10)}
                                value={invoiceForm.dueDateUtc}
                                onChange={e => setInvoiceForm({ ...invoiceForm, dueDateUtc: e.target.value })} />
                        </label>

                        <label>
                            Subtotal (INR) *
                            <input type="number" min="0.01" step="0.01" required
                                value={invoiceForm.subtotal}
                                onChange={e => setInvoiceForm({ ...invoiceForm, subtotal: e.target.value })} />
                        </label>

                        <label>
                            Tax Amount (INR)
                            <input type="number" min="0" step="0.01"
                                value={invoiceForm.taxAmount}
                                onChange={e => setInvoiceForm({ ...invoiceForm, taxAmount: e.target.value })} />
                        </label>

                        <label className="finance-full-field">
                            Notes
                            <textarea rows="3" value={invoiceForm.notes}
                                onChange={e => setInvoiceForm({ ...invoiceForm, notes: e.target.value })} />
                        </label>

                        <div className="finance-form-total" style={{ display: "grid", gap: 6, padding: 12, background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 6 }}>
                            <div style={{ fontSize: 12, color: "#475569", fontWeight: 600 }}>INVOICE PREVIEW</div>
                            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                                <span>Subtotal: {money(invoiceForm.subtotal)}</span>
                                <span>Tax: {money(invoiceForm.taxAmount)}</span>
                                <strong>Total: {money(Number(invoiceForm.subtotal || 0) + Number(invoiceForm.taxAmount || 0))}</strong>
                            </div>
                        </div>

                        <button className="button-primary" type="submit">Create Draft Invoice</button>
                    </form>
                    <p className="finance-hint">New invoices are saved as Draft. Issue them from the invoice list when ready.</p>
                </article>
            )}

            {activeSection === "invoice-detail" && selectedInvoice && (
                <article className="dashboard-card finance-panel">
                    <div className="finance-list-heading">
                        <div>
                            <h3>{selectedInvoice.invoiceNumber}</h3>
                            <p>{selectedInvoice.customerName}</p>
                        </div>
                        <button className="button-secondary" onClick={() => setActiveSection("invoices")}>Back to invoices</button>
                    </div>

                    <div className="finance-detail-grid">
                        <div><span>Total</span><strong>{money(selectedInvoice.totalAmount)}</strong></div>
                        <div><span>Paid</span><strong>{money(selectedInvoice.amountPaid)}</strong></div>
                        <div><span>Outstanding</span><strong>{money(selectedInvoice.outstandingAmount)}</strong></div>
                        <div><span>Status</span><strong>{selectedInvoice.status}</strong></div>
                    </div>

                    {selectedInvoice.status !== "Draft" && selectedInvoice.status !== "Cancelled" &&
                        Number(selectedInvoice.outstandingAmount) > 0 && (
                        <form className="finance-form finance-payment-form" onSubmit={recordPayment}>
                            <h4>Record Payment</h4>
                            <label>
                                Amount (INR) *
                                <input type="number" min="0.01" max={selectedInvoice.outstandingAmount}
                                    step="0.01" required value={paymentForm.amount}
                                    onChange={e => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
                            </label>
                            <label>
                                Payment Method *
                                <select value={paymentForm.paymentMethod}
                                    onChange={e => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}>
                                    {["Bank Transfer", "UPI", "Cash", "Cheque", "Card", "Other"].map(x => (
                                        <option key={x}>{x}</option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Payment Date
                                <input type="date" required value={paymentForm.paymentDateUtc}
                                    onChange={e => setPaymentForm({ ...paymentForm, paymentDateUtc: e.target.value })} />
                            </label>
                            <label>
                                Reference Number
                                <input value={paymentForm.referenceNumber}
                                    onChange={e => setPaymentForm({ ...paymentForm, referenceNumber: e.target.value })} />
                            </label>
                            <button className="button-primary" type="submit">Save Payment</button>
                        </form>
                    )}

                    <h4>Payment History</h4>
                    <div className="settings-table-wrap">
                        <table>
                            <thead><tr><th>Date</th><th>Method</th><th>Reference</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead>
                            <tbody>
                                {(selectedInvoice.payments || []).map(payment => (
                                    <tr key={payment.id}>
                                        <td>{date(payment.paymentDateUtc)}</td>
                                        <td>{payment.paymentMethod}</td>
                                        <td>{payment.referenceNumber || "—"}</td>
                                        <td>{money(payment.amount)}</td>
                                        <td>{payment.status}</td>
                                        <td>
                                            {payment.status === "Recorded" && (
                                                <button className="finance-link danger" onClick={() => setConfirmAction({
                                                    title: "Void Payment",
                                                    message: `Void this payment of ${money(payment.amount)}?`,
                                                    confirmLabel: "Void Payment",
                                                    run: async () => {
                                                        const ok = await perform(
                                                            () => financeService.voidPayment(payment.id),
                                                            "Payment voided."
                                                        );
                                                        if (ok) await openInvoice(selectedInvoice.id);
                                                    }
                                                })}>Void</button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {(selectedInvoice.payments || []).length === 0 &&
                                    <tr><td colSpan="6" className="finance-empty">No payments recorded.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </article>
            )}

            {activeSection === "expenses" && (
                <article className="dashboard-card finance-panel">
                    <div className="finance-list-heading">
                        <h3>Operating Expenses</h3>
                        <span>{expenses.length} records</span>
                    </div>
                    <div className="settings-table-wrap">
                        <table>
                            <thead>
                                <tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th>Shipment</th><th>Vehicle</th><th>Amount</th></tr>
                            </thead>
                            <tbody>
                                {expenses.map(expense => (
                                    <tr key={expense.id}>
                                        <td>{date(expense.expenseDateUtc)}</td>
                                        <td>{expense.category}</td>
                                        <td>{expense.description}</td>
                                        <td>{expense.vendor || "—"}</td>
                                        <td>{expense.trackingNumber || "—"}</td>
                                        <td>{expense.vehicleNumber || "—"}</td>
                                        <td>{money(expense.amount)}</td>
                                    </tr>
                                ))}
                                {expenses.length === 0 &&
                                    <tr><td colSpan="7" className="finance-empty">No expenses recorded.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                </article>
            )}

            {activeSection === "create-expense" && (
                <article className="dashboard-card finance-panel">
                    <h3>Record Operating Expense</h3>
                    <form className="finance-form" onSubmit={createExpense}>
                        <label>
                            Category *
                            <select value={expenseForm.category}
                                onChange={e => setExpenseForm({ ...expenseForm, category: e.target.value })}>
                                {["Fuel", "Maintenance", "Vehicle", "Driver", "Toll", "Warehouse", "Packaging", "Insurance", "Salary", "Other"].map(x => (
                                    <option key={x}>{x}</option>
                                ))}
                            </select>
                        </label>

                        <label>
                            Description *
                            <input required maxLength="250" value={expenseForm.description}
                                onChange={e => setExpenseForm({ ...expenseForm, description: e.target.value })} />
                        </label>

                        <label>
                            Amount (INR) *
                            <input type="number" min="0.01" step="0.01" required value={expenseForm.amount}
                                onChange={e => setExpenseForm({ ...expenseForm, amount: e.target.value })} />
                        </label>

                        <label>
                            Expense Date *
                            <input type="date" required value={expenseForm.expenseDateUtc}
                                onChange={e => setExpenseForm({ ...expenseForm, expenseDateUtc: e.target.value })} />
                        </label>

                        <label>
                            Vendor
                            <input value={expenseForm.vendor}
                                onChange={e => setExpenseForm({ ...expenseForm, vendor: e.target.value })} />
                        </label>

                        <label>
                            Reference Number
                            <input value={expenseForm.referenceNumber}
                                onChange={e => setExpenseForm({ ...expenseForm, referenceNumber: e.target.value })} />
                        </label>

                        <label>
                            Shipment ID (optional)
                            <input type="number" min="1" value={expenseForm.shipmentId}
                                onChange={e => setExpenseForm({ ...expenseForm, shipmentId: e.target.value })} />
                        </label>

                        <label>
                            Vehicle ID (optional)
                            <input type="number" min="1" value={expenseForm.vehicleId}
                                onChange={e => setExpenseForm({ ...expenseForm, vehicleId: e.target.value })} />
                        </label>

                        <label className="finance-full-field">
                            Notes
                            <textarea rows="3" value={expenseForm.notes}
                                onChange={e => setExpenseForm({ ...expenseForm, notes: e.target.value })} />
                        </label>

                        <button className="button-primary" type="submit">Save Expense</button>
                    </form>
                </article>
            )}

            <p className="finance-footnote">
                Financial records are stored in the Qubriq database. Net cash position is calculated from recorded invoice collections minus recorded expenses; it is not an accounting profit figure.
            </p>

            <ConfirmDialog
                open={Boolean(confirmAction)}
                title={confirmAction?.title || "Confirm Action"}
                message={confirmAction?.message || ""}
                confirmLabel={confirmAction?.confirmLabel || "Confirm"}
                variant="danger"
                busy={confirmBusy}
                onConfirm={async () => {
                    if (!confirmAction) return;
                    setConfirmBusy(true);
                    try {
                        await confirmAction.run();
                        toast.success("Action completed.");
                        setConfirmAction(null);
                    } finally {
                        setConfirmBusy(false);
                    }
                }}
                onCancel={() => setConfirmAction(null)}
            />
        </section>
    );
}

export default FinancePage;
