import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import "../styles/auth.css";

function UnauthorizedPage() {
    const { logout } = useAuth();
    const navigate = useNavigate();

    function handleSignOut() {
        logout();
        navigate("/login", { replace: true });
    }

    return (
        <main className="auth-page">
            <section className="auth-card">
                <Link to="/" className="auth-brand">Qubriq</Link>
                <p className="auth-eyebrow">403 · ACCESS DENIED</p>
                <h1>Access denied</h1>
                <p className="auth-description">
                    Your account does not have permission to access this workspace.
                </p>
                <div style={{ display: "grid", gap: 10 }}>
                    <Link to="/" className="qb-btn qb-btn-primary">Return home</Link>
                    <button type="button" className="qb-btn qb-btn-secondary" onClick={handleSignOut}>
                        Sign out
                    </button>
                </div>
            </section>
        </main>
    );
}

export default UnauthorizedPage;
