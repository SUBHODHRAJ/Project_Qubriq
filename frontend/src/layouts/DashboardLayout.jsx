import { useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
    Activity,
    AlertTriangle,
    BarChart3,
    Box,
    Boxes,
    ClipboardList,
    FileCheck,
    IndianRupee,
    LayoutDashboard,
    LogOut,
    MapPin,
    Menu,
    MessageSquare,
    Package,
    PanelLeftClose,
    PanelLeftOpen,
    Route as RouteIcon,
    Search,
    Settings,
    ShieldCheck,
    Truck,
    Users,
    X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import "../styles/dashboard.css";

const navigationGroups = [
    {
        group: "Control Tower",
        items: [
            { label: "Overview", path: "/app/overview", icon: LayoutDashboard },
            { label: "Bookings", path: "/app/bookings", icon: ClipboardList },
            { label: "Shipments", path: "/app/shipments", icon: Package },
            { label: "Deliveries", path: "/app/deliveries", icon: Truck }
        ]
    },
    {
        group: "Operations",
        items: [
            { label: "Cargo Management", path: "/app/cargo", icon: Box },
            { label: "Fleet & Planning", path: "/app/fleet", icon: Truck },
            { label: "Load Optimization", path: "/app/load-optimization", icon: Boxes },
            { label: "Compliance", path: "/app/compliance", icon: FileCheck },
            { label: "Route & Transportation", path: "/app/routes", icon: RouteIcon },
            { label: "Shipment Tracking", path: "/app/tracking", icon: MapPin }
        ]
    },
    {
        group: "Intelligence & Connect",
        items: [
            { label: "Predictive Intelligence", path: "/app/predictions", icon: Activity },
            { label: "Network Intelligence", path: "/app/network", icon: AlertTriangle },
            { label: "Qubriq Connect", path: "/app/whatsapp", icon: MessageSquare },
            { label: "Analytics", path: "/app/analytics", icon: BarChart3 }
        ]
    },
    {
        group: "Administration",
        adminOnly: true,
        items: [
            { label: "Customers", path: "/app/customers", icon: Users, adminOnly: true },
            { label: "Finance", path: "/app/finance", icon: IndianRupee, adminOnly: true },
            { label: "Users & Audit", path: "/app/users", icon: ShieldCheck, adminOnly: true },
            { label: "Settings", path: "/app/settings", icon: Settings, adminOnly: true }
        ]
    }
];

function DashboardLayout() {
    const { user, roles, hasRole, logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [globalQuery, setGlobalQuery] = useState("");
    const [mobileOpen, setMobileOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);

    const isAdmin = hasRole("Admin");
    const visibleGroups = navigationGroups
        .filter((group) => !group.adminOnly || isAdmin)
        .map((group) => ({
            ...group,
            items: group.items.filter((item) => !item.adminOnly || isAdmin)
        }));

    const activeItem = visibleGroups
        .flatMap((g) => g.items)
        .find((item) => location.pathname.startsWith(item.path));
    const currentLabel = activeItem?.label || "Control Tower";

    const roleLabel = roles.join(", ") || "User";
    const displayName = user?.fullName || "User";

    function handleLogout() {
        logout();
        navigate("/login", { replace: true });
    }

    function handleGlobalSearch(event) {
        event.preventDefault();
        const term = globalQuery.trim();
        setMobileOpen(false);
        if (!term) {
            navigate("/app/shipments");
            return;
        }
        navigate(`/app/shipments?search=${encodeURIComponent(term)}`);
    }

    return (
        <div className="dashboard-shell">
            {mobileOpen && (
                <div
                    className="mobile-nav-backdrop"
                    onClick={() => setMobileOpen(false)}
                    aria-hidden="true"
                />
            )}

            <aside className={`dashboard-sidebar${mobileOpen ? " mobile-open" : ""}${collapsed ? " collapsed" : ""}`}>
                <div className="sidebar-brand" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    {!collapsed && (
                        <div>
                            <div className="sidebar-brand-name">Qubriq</div>
                            <div className="sidebar-brand-caption">
                                Logistics operating system
                            </div>
                        </div>
                    )}
                    <button
                        type="button"
                        className="sidebar-collapse-btn"
                        onClick={() => setCollapsed((c) => !c)}
                        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                    >
                        {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
                    </button>
                    <button
                        type="button"
                        className="mobile-nav-close"
                        onClick={() => setMobileOpen(false)}
                        aria-label="Close navigation"
                    >
                        <X size={18} />
                    </button>
                </div>

                <nav className="sidebar-navigation" aria-label="Main navigation">
                    {visibleGroups.map((group) => (
                        <div key={group.group} className="sidebar-group">
                            {!collapsed && (
                                <div className="sidebar-group-label">{group.group}</div>
                            )}
                            {group.items.map((item) => {
                                const Icon = item.icon;
                                return (
                                    <NavLink
                                        key={item.path}
                                        to={item.path}
                                        title={item.label}
                                        onClick={() => setMobileOpen(false)}
                                        className={({ isActive }) =>
                                            `sidebar-link${isActive ? " active" : ""}`
                                        }
                                    >
                                        <span className="sidebar-icon" aria-hidden="true">
                                            <Icon size={16} strokeWidth={2} />
                                        </span>
                                        {!collapsed && <span>{item.label}</span>}
                                    </NavLink>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                <div className="sidebar-footer">
                    {!collapsed && (
                        <div className="sidebar-user-card">
                            <span className="profile-avatar" aria-hidden="true">
                                {displayName.charAt(0).toUpperCase()}
                            </span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                                <div className="sidebar-user-name">{displayName}</div>
                                <div className="sidebar-user-role">{roleLabel}</div>
                            </div>
                            <button
                                type="button"
                                className="sidebar-collapse-btn"
                                onClick={handleLogout}
                                aria-label="Sign out"
                                title="Sign out"
                            >
                                <LogOut size={15} />
                            </button>
                        </div>
                    )}
                </div>
            </aside>

            <div className="dashboard-main">
                <header className="dashboard-topbar">
                    <div className="topbar-left">
                        <button
                            type="button"
                            className="mobile-nav-toggle"
                            onClick={() => setMobileOpen(true)}
                            aria-label="Open navigation menu"
                        >
                            <Menu size={18} />
                        </button>

                        <div className="topbar-breadcrumb" aria-label="Current section">
                            <span>Qubriq</span>
                            <span aria-hidden="true">/</span>
                            <strong>{currentLabel}</strong>
                        </div>

                        <form className="global-search" onSubmit={handleGlobalSearch} role="search">
                            <Search size={15} className="search-icon" aria-hidden="true" />
                            <input
                                type="search"
                                value={globalQuery}
                                onChange={(e) => setGlobalQuery(e.target.value)}
                                placeholder="Search shipments & press Enter..."
                                aria-label="Global shipment search"
                            />
                        </form>
                    </div>

                    <div className="topbar-actions">
                        <span className="ops-status-pill" title="Connected to Qubriq API and MySQL">
                            <span className="ops-status-dot" aria-hidden="true" />
                            Control Tower
                        </span>

                        <div className="topbar-user-card">
                            <span className="profile-avatar" aria-hidden="true">
                                {displayName.charAt(0).toUpperCase()}
                            </span>
                            <div className="topbar-user-meta">
                                <strong className="topbar-user-name">{displayName}</strong>
                                <span className="topbar-role-badge">{roleLabel}</span>
                            </div>
                        </div>

                        <button
                            type="button"
                            className="qb-btn qb-btn-secondary topbar-signout-btn"
                            onClick={handleLogout}
                            aria-label="Sign out"
                            title="Sign out"
                        >
                            <LogOut size={14} aria-hidden="true" />
                            <span>Sign out</span>
                        </button>
                    </div>
                </header>

                <main className="dashboard-content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

export default DashboardLayout;
