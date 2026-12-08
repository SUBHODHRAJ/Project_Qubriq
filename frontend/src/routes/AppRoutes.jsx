import { Routes, Route, Navigate } from "react-router-dom";

import { useAuth } from "../context/AuthContext";
import { getRoleHome } from "./roleHome";
import ProtectedRoute from "./ProtectedRoute";

import LandingPage from "../pages/LandingPage";
import LoginPage from "../pages/LoginPage";
import SignupPage from "../pages/SignupPage";
import NotFoundPage from "../pages/NotFoundPage";
import UnauthorizedPage from "../pages/UnauthorizedPage";
import CustomerPortalPage from "../pages/CustomerPortalPage";
import RecipientPortalPage from "../pages/RecipientPortalPage";

import DashboardLayout from "../layouts/DashboardLayout";
import CommandCenterPage from "../pages/CommandCenterPage";
import CustomersPage from "../pages/CustomersPage";
import BookingsPage from "../pages/BookingsPage";
import ShipmentsPage from "../pages/ShipmentsPage";
import ShipmentDetailsPage from "../pages/ShipmentDetailsPage";
import DeliveryOperationsPage from "../pages/DeliveryOperationsPage";
import FleetPage from "../pages/FleetPage";
import LoadOptimizationPage from "../pages/LoadOptimizationPage";
import CargoManagementPage from "../pages/CargoManagementPage";
import CompliancePage from "../pages/CompliancePage";
import RoutePlanningPage from "../pages/RoutePlanningPage";
import LiveTrackingPage from "../pages/LiveTrackingPage";
import IntelliSimulationPage from "../pages/IntelliSimulationPage";
import SupportConnectPage from "../pages/SupportConnectPage";
import ModulePage from "../pages/ModulePage";
import AdminSettingsPage from "../pages/AdminSettingsPage";
import AnalyticsPage from "../pages/AnalyticsPage";
import FinancePage from "../pages/FinancePage";
import UsersPage from "../pages/UsersPage";

const internalRoles = ["Admin", "OperationsDispatcher"];

const modules = [
    { path: "fleet", title: "Fleet & Capacity Planning", description: "Manage vehicles, driver assignments and shipment allocation.", component: FleetPage },

    { path: "compliance", title: "Compliance & E-Way Bill Management", description: "Manage shipment documents, E-Way Bill validity and compliance checks.", component: CompliancePage },
    { path: "routes", title: "Route & Transportation Planning", description: "Plan trips, compare routes and check delivery feasibility and E-Way Bill validity.", component: RoutePlanningPage },
    { path: "tracking", title: "Shipment Tracking", description: "Review shipment status and recorded operational tracking events.", component: LiveTrackingPage },
    { path: "simulation", title: "Intelli Simulation", description: "Unified hub-graph network disruption and predictive transit simulation.", component: IntelliSimulationPage },
    { path: "whatsapp", title: "Qubriq Connect", description: "Manage customer support conversations and message drafts.", component: SupportConnectPage },
];

function HomeRedirect() {
    const { isAuthenticated, roles } = useAuth();

    if (!isAuthenticated) return <LandingPage />;

    return <Navigate to={getRoleHome(roles)} replace />;
}

function AppRoutes() {
    return (
        <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/unauthorized" element={<UnauthorizedPage />} />

            <Route element={<ProtectedRoute allowedRoles={["BookingCustomer"]} />}>
                <Route path="/customer" element={<CustomerPortalPage />} />
                <Route path="/customer/bookings" element={<BookingsPage />} />
                <Route path="/customer/bookings/new" element={<BookingsPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["ShipmentRecipient"]} />}>
                <Route path="/recipient" element={<RecipientPortalPage />} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={internalRoles} />}>
                <Route path="/app" element={<DashboardLayout />}>
                    <Route index element={<Navigate to="overview" replace />} />
                    <Route path="overview" element={<CommandCenterPage />} />
                    <Route path="bookings" element={<BookingsPage />} />
                    <Route path="bookings/new" element={<BookingsPage />} />
                    <Route path="shipments" element={<Navigate to="/app/deliveries" replace />} />
                    <Route path="deliveries" element={<DeliveryOperationsPage />} />
                    <Route path="load-optimization" element={<LoadOptimizationPage />} />
                    <Route path="cargo" element={<CargoManagementPage />} />
                    <Route path="analytics" element={<Navigate to="/app/settings?tab=analytics" replace />} />
                    <Route path="predictions" element={<Navigate to="/app/simulation" replace />} />
                    <Route path="network" element={<Navigate to="/app/simulation" replace />} />
                    <Route path="shipments/:id" element={<ShipmentDetailsPage />} />

                    <Route element={<ProtectedRoute allowedRoles={["Admin"]} />}>
                        <Route path="customers" element={<Navigate to="/app/settings?tab=customers" replace />} />
                        <Route path="finance" element={<Navigate to="/app/settings?tab=finance" replace />} />
                        <Route path="users" element={<Navigate to="/app/settings?tab=users" replace />} />
                        <Route path="settings" element={<AdminSettingsPage />} />
                    </Route>

                    {modules.map(module => {
                        const PageComponent = module.component;

                        return (
                            <Route
                                key={module.path}
                                path={module.path}
                                element={
                                    PageComponent
                                        ? <PageComponent />
                                        : <ModulePage
                                            title={module.title}
                                            description={module.description}
                                        />
                                }
                            />
                        );
                    })}
                </Route>
            </Route>

            <Route path="/404" element={<NotFoundPage />} />
            <Route path="*" element={<Navigate to="/404" replace />} />
        </Routes>
    );
}

export default AppRoutes;
















