import { useEffect, useState } from "react";
import { registrationService } from "../services/registrationService";

const defaults = {
    publicRegistrationEnabled: true,
    bookingCustomerSignupEnabled: true,
    finalRecipientSignupEnabled: false,
    requireAdminApproval: false,
    activatePublicAccountsImmediately: true,
    adminAccountCreationEnabled: true
};

const fields = [
    ["publicRegistrationEnabled", "Allow public registration"],
    ["bookingCustomerSignupEnabled", "Booking Customer signup"],
    ["finalRecipientSignupEnabled", "Final Recipient signup"],
    ["requireAdminApproval", "Require Admin approval"],
    ["activatePublicAccountsImmediately", "Activate public accounts immediately"],
    ["adminAccountCreationEnabled", "Allow Admin account creation"]
];

export default function GeneralSettings() {
    const [policy, setPolicy] = useState(defaults);
    const [pending, setPending] = useState([]);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");
    const [busy, setBusy] = useState(false);

    async function load() {
        try {
            const [p, u] = await Promise.all([
                registrationService.adminPolicy(),
                registrationService.pending()
            ]);

            setPolicy(Object.fromEntries(
                fields.map(([key]) => [key, Boolean(p[key])])
            ));
            setPending(u || []);
        } catch (e) {
            setError(e.message || "Unable to load settings.");
        }
    }

    useEffect(() => {
        load();
    }, []);

    async function save(e) {
        e.preventDefault();
        setBusy(true);
        setError("");
        setMessage("");

        try {
            await registrationService.savePolicy(policy);
            setMessage("Registration policy saved.");
            await load();
        } catch (e) {
            setError(e.message || "Unable to save settings.");
        } finally {
            setBusy(false);
        }
    }

    async function approve(id) {
        setError("");
        setMessage("");

        try {
            await registrationService.approve(id);
            setMessage("Account approved.");
            await load();
        } catch (e) {
            setError(e.message || "Unable to approve account.");
        }
    }

    return (
        <div className="general-settings">
            <div className="settings-section-intro">
                <h2>General Settings</h2>
                <p>Manage public signup rules and pending account approvals.</p>
            </div>

            <form className="dashboard-card settings-card" onSubmit={save}>
                <h2>Registration policy</h2>
                <p>Updates are stored in MySQL and apply to subsequent registration requests.</p>

                <div className="settings-policy-fields">
                    {fields.map(([key, label]) => (
                        <label key={key} className="settings-checkbox-row">
                            <input
                                type="checkbox"
                                checked={Boolean(policy[key])}
                                onChange={e => setPolicy(previous => ({
                                    ...previous,
                                    [key]: e.target.checked
                                }))}
                            />
                            <strong>{label}</strong>
                        </label>
                    ))}
                </div>

                <button type="submit" disabled={busy}>
                    {busy ? "Saving..." : "Save settings"}
                </button>
            </form>

            <div className="dashboard-card settings-card settings-approvals">
                <h2>Pending approvals</h2>

                {pending.length === 0 ? (
                    <p>No inactive accounts found.</p>
                ) : (
                    <div className="settings-table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Email</th>
                                    <th>Role</th>
                                    <th>Created</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {pending.map(user => (
                                    <tr key={user.id}>
                                        <td>{user.fullName}</td>
                                        <td>{user.email}</td>
                                        <td>{(user.roles || []).join(", ")}</td>
                                        <td>{new Date(user.createdAtUtc).toLocaleString()}</td>
                                        <td>
                                            <button
                                                type="button"
                                                onClick={() => approve(user.id)}
                                            >
                                                Approve
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {message && <p className="settings-success" role="status">{message}</p>}
            {error && <p className="settings-error" role="alert">{error}</p>}
        </div>
    );
}
