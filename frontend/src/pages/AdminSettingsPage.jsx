import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import AnalyticsPage from "./AnalyticsPage";
import GeneralSettings from "./GeneralSettings";
import FinancePage from "./FinancePage";
import CustomersPage from "./CustomersPage";
import UsersPage from "./UsersPage";
import "../styles/settings-workspace.css";

const tabs = [
    { id: "analytics", label: "Analytics" },
    { id: "customers", label: "Customers" },
    { id: "finance", label: "Finance" },
    { id: "users", label: "Users & Audit" },
    { id: "general", label: "General Settings" }
];

export default function AdminSettingsPage() {
    const [searchParams, setSearchParams] = useSearchParams();
    const tabParam = searchParams.get("tab");
    const [activeTab, setActiveTab] = useState(
        tabs.some(t => t.id === tabParam) ? tabParam : "analytics"
    );

    useEffect(() => {
        if (tabParam && tabs.some(t => t.id === tabParam)) {
            setActiveTab(tabParam);
        }
    }, [tabParam]);

    function selectTab(id) {
        setActiveTab(id);
        setSearchParams({ tab: id }, { replace: true });
    }

    return (
        <section className="module-page settings-workspace">
            <div className="page-heading-row settings-heading">
                <div>
                    <span className="settings-eyebrow">ADMINISTRATION</span>
                    <h1>Settings & Business Intelligence</h1>
                    <p>Manage platform settings, customers, users & audit, operational analytics and financial records.</p>
                </div>
            </div>

            <nav className="settings-tabs" aria-label="Settings sections">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        type="button"
                        className={`settings-tab ${activeTab === tab.id ? "active" : ""}`}
                        onClick={() => selectTab(tab.id)}
                        aria-current={activeTab === tab.id ? "page" : undefined}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <div className="settings-tab-content">
                {activeTab === "analytics" && <AnalyticsPage />}
                {activeTab === "customers" && <CustomersPage />}
                {activeTab === "finance" && <FinancePage />}
                {activeTab === "users" && <UsersPage />}
                {activeTab === "general" && <GeneralSettings />}
            </div>
        </section>
    );
}
