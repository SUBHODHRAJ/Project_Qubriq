import { useCallback, useEffect, useMemo, useState } from "react";
import { liveTrackingService } from "../services/liveTrackingService";
import RouteSimulator from "../components/RouteSimulator";
import "../styles/dashboard.css";
import "../styles/live-tracking.css";

const formatDate = value => {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const statusClass = value =>
    String(value || "unknown").toLowerCase().replace(/[^a-z0-9]+/g, "-");

const getEvents = data => {
    if (Array.isArray(data)) return data;
    return data?.auditEvents ||
        data?.auditHistory ||
        data?.auditLogs ||
        data?.events ||
        data?.history ||
        [];
};

function LiveTrackingPage() {
    const [shipments, setShipments] = useState([]);
    const [selectedId, setSelectedId] = useState("");
    const [trackingData, setTrackingData] = useState(null);
    const [search, setSearch] = useState("");
    const [loadingShipments, setLoadingShipments] = useState(true);
    const [loadingTracking, setLoadingTracking] = useState(false);
    const [error, setError] = useState("");

    const loadShipments = useCallback(async () => {
        setLoadingShipments(true);
        setError("");

        try {
            const result = await liveTrackingService.getShipments();
            const items = Array.isArray(result) ? result : [];
            setShipments(items);

            if (!selectedId && items.length) {
                setSelectedId(String(items[0].id));
            }
        } catch (err) {
            setError(err.message || "Unable to load shipments.");
        } finally {
            setLoadingShipments(false);
        }
    }, [selectedId]);

    const loadTracking = useCallback(async id => {
        if (!id) {
            setTrackingData(null);
            return;
        }

        setLoadingTracking(true);
        setError("");

        try {
            const result = await liveTrackingService.getShipmentTracking(id);
            setTrackingData(result);
        } catch (err) {
            setTrackingData(null);
            setError(err.message || "Unable to load shipment tracking history.");
        } finally {
            setLoadingTracking(false);
        }
    }, []);

    useEffect(() => {
        loadShipments();
    }, [loadShipments]);

    useEffect(() => {
        if (selectedId) loadTracking(selectedId);
    }, [selectedId, loadTracking]);

    const filteredShipments = useMemo(() => {
        const term = search.trim().toLowerCase();

        return shipments.filter(item =>
            !term ||
            String(item.trackingNumber || "").toLowerCase().includes(term) ||
            String(item.origin || "").toLowerCase().includes(term) ||
            String(item.destination || "").toLowerCase().includes(term) ||
            String(item.status || "").toLowerCase().includes(term)
        );
    }, [shipments, search]);

    const shipment = trackingData?.shipment ||
        shipments.find(item => String(item.id) === String(selectedId));

    const events = useMemo(() => {
        return getEvents(trackingData)
            .slice()
            .sort((a, b) =>
                new Date(b.createdAtUtc || b.timestamp || b.date || 0) -
                new Date(a.createdAtUtc || a.timestamp || a.date || 0)
            );
    }, [trackingData]);

    const latestEvent = events[0];

    return (
        <section className="module-page tracking-page">
            <header className="tracking-header">
                <div>
                    <span className="tracking-eyebrow">OPERATIONS / VISIBILITY</span>
                    <h1>Live Shipment Tracking</h1>
                    <p>
                        Review shipment progress and recorded operational events
                        from booking through delivery.
                    </p>
                </div>

                <button
                    type="button"
                    className="button-secondary"
                    onClick={() => {
                        loadShipments();
                        if (selectedId) loadTracking(selectedId);
                    }}
                    disabled={loadingShipments || loadingTracking}
                >
                    ↻ Refresh
                </button>
            </header>

            {error && (
                <div className="dispatcher-error" role="alert">{error}</div>
            )}

            <div className="tracking-notice">
                <strong>Tracking data source: Recorded operational events</strong>
                <p>
                    This page displays shipment status and audit events recorded
                    by Qubriq. Live GPS coordinates, vehicle telemetry and
                    real-time map tracking are not currently connected.
                </p>
            </div>

            <div className="tracking-layout">
                <aside className="tracking-shipment-panel">
                    <div className="tracking-panel-heading">
                        <div>
                            <h2>Shipments</h2>
                            <span>{shipments.length} records</span>
                        </div>
                    </div>

                    <input
                        className="tracking-search"
                        type="search"
                        placeholder="Search tracking ID or location..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />

                    {loadingShipments ? (
                        <div className="tracking-empty">Loading shipments...</div>
                    ) : (
                        <div className="tracking-shipment-list">
                            {filteredShipments.map(item => (
                                <button
                                    type="button"
                                    key={item.id}
                                    className={`tracking-shipment-item ${
                                        String(item.id) === String(selectedId) ? "selected" : ""
                                    }`}
                                    onClick={() => setSelectedId(String(item.id))}
                                >
                                    <span className="tracking-item-top">
                                        <strong>{item.trackingNumber || `Shipment #${item.id}`}</strong>
                                        <span className={`tracking-status ${statusClass(item.status)}`}>
                                            {item.status || "Unknown"}
                                        </span>
                                    </span>
                                    <span className="tracking-route">
                                        {item.origin || "—"} → {item.destination || "—"}
                                    </span>
                                </button>
                            ))}

                            {!filteredShipments.length && (
                                <div className="tracking-empty">No matching shipments.</div>
                            )}
                        </div>
                    )}
                </aside>

                <main className="tracking-detail-panel">
                    {!selectedId ? (
                        <div className="tracking-empty">
                            Select a shipment to view its tracking history.
                        </div>
                    ) : loadingTracking ? (
                        <div className="tracking-empty">Loading tracking history...</div>
                    ) : (
                        <>
                            <section className="tracking-summary">
                                <div>
                                    <span className="tracking-summary-label">TRACKING NUMBER</span>
                                    <h2>
                                        {shipment?.trackingNumber || `Shipment #${selectedId}`}
                                    </h2>
                                    <p>
                                        {shipment?.origin || "—"} → {shipment?.destination || "—"}
                                    </p>
                                </div>
                                <span className={`tracking-status large ${statusClass(shipment?.status)}`}>
                                    {shipment?.status || "Unknown"}
                                </span>
                            </section>

                            <div className="tracking-stats">
                                <article>
                                    <span>Recorded events</span>
                                    <strong>{events.length}</strong>
                                </article>
                                <article>
                                    <span>Latest activity</span>
                                    <strong>{formatDate(
                                        latestEvent?.createdAtUtc ||
                                        latestEvent?.timestamp ||
                                        latestEvent?.date
                                    )}</strong>
                                </article>
                                <article>
                                    <span>Expected delivery</span>
                                    <strong>{formatDate(shipment?.expectedDeliveryUtc)}</strong>
                                </article>
                            </div>

                            <RouteSimulator
                                origin={shipment?.origin || ""}
                                destination={shipment?.destination || ""}
                                allowCustomPlaces={!shipment}
                            />

                            <section className="tracking-timeline-section">
                                <div className="tracking-section-heading">
                                    <div>
                                        <h2>Shipment Activity Timeline</h2>
                                        <p>Most recent recorded event appears first.</p>
                                    </div>
                                </div>

                                {!events.length ? (
                                    <div className="tracking-empty">
                                        No recorded tracking events are available for this shipment.
                                    </div>
                                ) : (
                                    <div className="tracking-timeline">
                                        {events.map((event, index) => (
                                            <article className="tracking-event" key={event.id || `${event.action}-${index}`}>
                                                <div className="tracking-event-marker">
                                                    <span />
                                                </div>
                                                <div className="tracking-event-content">
                                                    <div className="tracking-event-heading">
                                                        <strong>
                                                            {String(event.action || event.eventType || event.status || "Shipment event")
                                                                .replaceAll("_", " ")}
                                                        </strong>
                                                        <time>
                                                            {formatDate(
                                                                event.createdAtUtc ||
                                                                event.timestamp ||
                                                                event.date
                                                            )}
                                                        </time>
                                                    </div>
                                                    {event.entityType && (
                                                        <span className="tracking-event-type">
                                                            {event.entityType}
                                                            {event.entityId ? ` · #${event.entityId}` : ""}
                                                        </span>
                                                    )}
                                                    {event.details && (
                                                        <p>{event.details}</p>
                                                    )}
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </>
                    )}
                </main>
            </div>

            <footer className="tracking-footer">
                <strong>Data accuracy notice</strong>
                <p>
                    Timeline entries reflect events saved in the application.
                    They do not establish the vehicle's current physical location.
                </p>
            </footer>
        </section>
    );
}

export default LiveTrackingPage;
