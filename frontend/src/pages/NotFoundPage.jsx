import { Link } from "react-router-dom";
import "../styles/auth.css";

function NotFoundPage() {
    return (
        <main className="auth-page">
            <section className="auth-card">
                <Link to="/" className="auth-brand">Qubriq</Link>
                <p className="auth-eyebrow">404 · NOT FOUND</p>
                <h1>Page not found</h1>
                <p className="auth-description">
                    The page you requested does not exist or has been moved.
                </p>
                <Link to="/" className="qb-btn qb-btn-primary" style={{ width: "100%" }}>
                    Return to Home
                </Link>
            </section>
        </main>
    );
}

export default NotFoundPage;
