import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getRoleHome } from "../routes/roleHome";
import { registrationService } from "../services/registrationService";
import "../styles/auth.css";

export default function SignupPage() {
    const { isAuthenticated, roles } = useAuth();
    const [types, setTypes] = useState([]);
    const [type, setType] = useState("");
    const [form, setForm] = useState({
        fullName: "",
        email: "",
        password: "",
        companyName: "",
        contactName: "",
        phone: "",
        address: ""
    });
    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    useEffect(() => {
        registrationService.publicPolicy()
            .then(p => {
                setTypes(p.accountTypes || []);
                setType(p.accountTypes?.[0] || "");
            })
            .catch(e => setError(e.message || "Unable to load registration options."))
            .finally(() => setLoading(false));
    }, []);

    if (isAuthenticated) {
        return <Navigate to={getRoleHome(roles)} replace />;
    }

    const update = (key, value) => setForm(v => ({ ...v, [key]: value }));

    async function submit(e) {
        e.preventDefault();
        setError("");
        setMessage("");
        setBusy(true);
        try {
            const result = await registrationService.register({ ...form, accountType: type });
            setMessage(result.message || "Account created successfully. You can now sign in.");
        } catch (err) {
            setError(err.message || "Registration failed.");
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="auth-page">
            <section className={`auth-card${type === "BookingCustomer" ? " auth-card-wide" : ""}`}>
                <Link to="/" className="auth-brand">Qubriq</Link>
                <p className="auth-eyebrow">CREATE YOUR ACCOUNT</p>
                <h1>Join Qubriq</h1>
                <p className="auth-description">Create your Qubriq workspace account.</p>

                {loading && <p>Loading registration options...</p>}
                {!loading && types.length === 0 && (
                    <div className="auth-information">
                        Public registration is unavailable. Contact your administrator.
                    </div>
                )}

                {!loading && types.length > 0 && !message && (
                    <form className="auth-form" onSubmit={submit}>
                        <label>
                            Account type
                            <select value={type} onChange={e => setType(e.target.value)}>
                                {types.map(t => (
                                    <option key={t} value={t}>
                                        {t === "BookingCustomer" ? "Booking Customer" : "Final Recipient"}
                                    </option>
                                ))}
                            </select>
                        </label>

                        <div className="auth-form-grid">
                            <label>
                                Full name
                                <input required maxLength={150} placeholder="Your full name" value={form.fullName} onChange={e => update("fullName", e.target.value)} />
                            </label>
                            <label>
                                Email
                                <input required type="email" maxLength={254} placeholder="name@company.com" value={form.email} onChange={e => update("email", e.target.value)} />
                            </label>
                        </div>

                        <label>
                            Password (minimum 12 characters)
                            <input required type="password" minLength={12} maxLength={128} placeholder="At least 12 characters" value={form.password} onChange={e => update("password", e.target.value)} />
                        </label>

                        {type === "BookingCustomer" && (
                            <>
                                <div className="auth-form-grid">
                                    <label>
                                        Company name
                                        <input required maxLength={200} placeholder="Organization name" value={form.companyName} onChange={e => update("companyName", e.target.value)} />
                                    </label>
                                    <label>
                                        Contact person
                                        <input maxLength={150} placeholder="Primary contact" value={form.contactName} onChange={e => update("contactName", e.target.value)} />
                                    </label>
                                </div>
                                <label>
                                    Phone number
                                    <input maxLength={30} placeholder="+91..." value={form.phone} onChange={e => update("phone", e.target.value)} />
                                </label>
                                <label>
                                    Business address
                                    <textarea rows={2} maxLength={500} placeholder="Street, city, state" value={form.address} onChange={e => update("address", e.target.value)} />
                                </label>
                            </>
                        )}

                        {type === "FinalRecipient" && (
                            <>
                                <div className="auth-form-grid">
                                    <label>
                                        Phone number
                                        <input maxLength={30} placeholder="+91..." value={form.phone} onChange={e => update("phone", e.target.value)} />
                                    </label>
                                    <label>
                                        Receiving hub / city
                                        <input maxLength={150} placeholder="e.g. Bengaluru ICD" value={form.contactName} onChange={e => update("contactName", e.target.value)} />
                                    </label>
                                </div>
                                <label>
                                    Delivery address
                                    <textarea rows={2} maxLength={500} placeholder="Receiving dock or street address" value={form.address} onChange={e => update("address", e.target.value)} />
                                </label>
                            </>
                        )}

                        {error && <div className="auth-error" role="alert">{error}</div>}
                        <button type="submit" disabled={busy}>
                            {busy ? "Creating account..." : "Create account"}
                        </button>
                    </form>
                )}

                {message && (
                    <div className="auth-information" role="status">
                        <p style={{ margin: "0 0 12px" }}>{message}</p>
                        <Link to="/login" className="auth-primary-link">Proceed to Sign in</Link>
                    </div>
                )}

                <p className="auth-footer">Already registered? <Link to="/login">Sign in</Link></p>
                <Link to="/" className="auth-back-link">Back to home</Link>
            </section>
        </main>
    );
}
