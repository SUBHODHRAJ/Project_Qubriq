import React, { useEffect, useState } from 'react';
import complianceService from '../services/complianceService';
import ComplianceDetailsDrawer from '../components/compliance/ComplianceDetailsDrawer';
import '../styles/compliance.css';

export default function CompliancePage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dashboard, setDashboard] = useState(null);
  const [shipments, setShipments] = useState([]);
  const [allShipments, setAllShipments] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [selectedShipmentId, setSelectedShipmentId] = useState(null);
  const [pickedShipmentId, setPickedShipmentId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async (autoSyncIfEmpty = true) => {
    setLoading(true);
    setError('');
    try {
      const [dashData, shipData, alertData, rawShips] = await Promise.all([
        complianceService.getDashboard(),
        complianceService.getShipments({ status: statusFilter || undefined, search: search || undefined }),
        complianceService.getAlerts(),
        complianceService.getAvailableShipments().catch(() => []),
      ]);

      const evalItems = shipData?.items || (Array.isArray(shipData) ? shipData : []);
      const shipList = Array.isArray(rawShips) ? rawShips : rawShips?.items || [];
      setAllShipments(shipList);

      // If existing shipments exist in DB but haven't been evaluated yet, auto-sync once
      if (autoSyncIfEmpty && evalItems.length === 0 && shipList.length > 0 && !statusFilter && !search) {
        await complianceService.syncShipments();
        return loadData(false);
      }

      setDashboard(dashData);
      setShipments(evalItems);
      setAlerts(Array.isArray(alertData) ? alertData : []);
    } catch (err) {
      setError(err?.message || 'Failed to load compliance records. Ensure Qubriq.API is running on port 5066.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [statusFilter]);

  const handleSync = async () => {
    setLoading(true);
    setError('');
    try {
      await complianceService.syncShipments();
      await loadData(false);
    } catch (err) {
      setError(err?.message || 'Failed to sync existing shipments.');
      setLoading(false);
    }
  };

  const loadAudit = async () => {
    try {
      const logs = await complianceService.getAuditLogs();
      setAuditLogs(Array.isArray(logs) ? logs : []);
    } catch (err) {
      setError(err?.message || 'Unable to load audit logs.');
    }
  };

  return (
    <div className="compliance-container">
      <div className="compliance-header">
        <div>
          <h2>GST E-Way Bill &amp; Freight Compliance</h2>
          <p style={{ opacity: 0.75, fontSize: '0.9rem' }}>
            Statutory validity monitoring, document verification, and shipment dispatch compliance gates
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <select
            value={pickedShipmentId}
            onChange={(e) => setPickedShipmentId(e.target.value)}
            style={{ padding: '0.45rem 0.65rem', borderRadius: '6px', minWidth: '220px' }}
          >
            <option value="">Select a Shipment...</option>
            {allShipments.map((s) => (
              <option key={s.id} value={s.id}>
                {s.trackingNumber || `SHP-${s.id}`} ({s.origin} -&gt; {s.destination})
              </option>
            ))}
          </select>
          <button
            className="compliance-tab active"
            disabled={!pickedShipmentId}
            onClick={() => pickedShipmentId && setSelectedShipmentId(Number(pickedShipmentId))}
          >
            Manage E-Way Bill
          </button>
          <button className="compliance-tab" onClick={handleSync}>Sync Shipments</button>
          <button className="compliance-tab" onClick={() => loadData(false)}>Refresh</button>
        </div>
      </div>

      <div className="compliance-tabs">
        {['dashboard', 'workbench', 'alerts', 'audit'].map((tab) => (
          <button
            key={tab}
            className={`compliance-tab ${activeTab === tab ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(tab);
              if (tab === 'audit') loadAudit();
            }}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
            {tab === 'alerts' && alerts.length > 0 ? ` (${alerts.length})` : ''}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ color: '#f87171', padding: '0.75rem', border: '1px solid #f87171', borderRadius: '8px' }}>
          {error}
        </div>
      )}
      {loading && <div>Loading compliance telemetry...</div>}

      {!loading && activeTab === 'dashboard' && dashboard && (
        <div className="kpi-grid">
          <div className="kpi-card"><div className="kpi-label">Shipments Evaluated</div><div className="kpi-value">{dashboard.totalShipmentsEvaluated}</div></div>
          <div className="kpi-card"><div className="kpi-label">Compliant</div><div className="kpi-value" style={{ color: '#34d399' }}>{dashboard.compliantShipments}</div></div>
          <div className="kpi-card"><div className="kpi-label">Non-Compliant</div><div className="kpi-value" style={{ color: '#f87171' }}>{dashboard.nonCompliantShipments}</div></div>
          <div className="kpi-card"><div className="kpi-label">Pending Verification</div><div className="kpi-value" style={{ color: '#fbbf24' }}>{dashboard.pendingVerification}</div></div>
          <div className="kpi-card"><div className="kpi-label">Active E-Way Bills</div><div className="kpi-value">{dashboard.activeEWayBills}</div></div>
          <div className="kpi-card"><div className="kpi-label">Expiring Soon (&lt;48h)</div><div className="kpi-value" style={{ color: '#fbbf24' }}>{dashboard.expiringSoonEWayBills}</div></div>
          <div className="kpi-card"><div className="kpi-label">Expired E-Way Bills</div><div className="kpi-value" style={{ color: '#f87171' }}>{dashboard.expiredEWayBills}</div></div>
          <div className="kpi-card"><div className="kpi-label">Missing Documents</div><div className="kpi-value">{dashboard.missingDocuments}</div></div>
        </div>
      )}

      {!loading && activeTab === 'workbench' && (
        <>
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <input
              placeholder="Search tracking # or EWB..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadData(false)}
              style={{ padding: '0.5rem 0.75rem', borderRadius: '6px', minWidth: '240px' }}
            />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '0.5rem', borderRadius: '6px' }}>
              <option value="">All Compliance Statuses</option>
              <option value="Compliant">Compliant</option>
              <option value="NonCompliant">Non-Compliant</option>
              <option value="PendingVerification">Pending Verification</option>
              <option value="RequiresAttention">Requires Attention</option>
              <option value="Exempted">Exempted</option>
            </select>
          </div>
          <div className="compliance-table-wrap">
            <table className="compliance-table">
              <thead>
                <tr>
                  <th>Tracking #</th>
                  <th>Origin -&gt; Destination</th>
                  <th>E-Way Bill #</th>
                  <th>EWB Status</th>
                  <th>Valid Until (IST)</th>
                  <th>Vehicle</th>
                  <th>Compliance</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {shipments.length === 0 ? (
                  <tr><td colSpan="8" style={{ textAlign: 'center', opacity: 0.7 }}>No shipment compliance records yet. Click "Sync Shipments" above to evaluate existing shipments.</td></tr>
                ) : (
                  shipments.map((s) => (
                    <tr key={s.shipmentId}>
                      <td>{s.trackingNumber}</td>
                      <td>{s.origin} -&gt; {s.destination}</td>
                      <td>{s.eWayBillNumber || 'Not Registered'}</td>
                      <td><span className={`status-pill status-${s.eWayBillStatus}`}>{s.eWayBillStatus}</span></td>
                      <td>{s.validUntilUtc ? new Date(s.validUntilUtc).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : '-'}</td>
                      <td>{s.vehicleNumber || 'Unassigned'}</td>
                      <td><span className={`status-pill status-${s.complianceStatus}`}>{s.complianceStatus}</span></td>
                      <td style={{ display: 'flex', gap: '0.4rem' }}>
                        <button onClick={() => setSelectedShipmentId(s.shipmentId)}>Manage</button>
                        <button onClick={() => complianceService.evaluateShipment(s.shipmentId).then(() => loadData(false))}>Re-Evaluate</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {!loading && activeTab === 'alerts' && (
        <div className="compliance-table-wrap">
          <table className="compliance-table">
            <thead><tr><th>Category</th><th>Shipment</th><th>Message</th><th>Created</th><th>Action</th></tr></thead>
            <tbody>
              {alerts.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', opacity: 0.7 }}>No active compliance alerts.</td></tr>
              ) : (
                alerts.map((a) => (
                  <tr key={a.id}>
                    <td>{a.alertCategory}</td>
                    <td>#{a.shipmentId}</td>
                    <td>{a.message}</td>
                    <td>{new Date(a.createdAtUtc).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                    <td><button onClick={() => complianceService.acknowledgeAlert(a.id).then(() => loadData(false))}>Acknowledge</button></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {!loading && activeTab === 'audit' && (
        <div className="compliance-table-wrap">
          <table className="compliance-table">
            <thead><tr><th>Timestamp (IST)</th><th>User</th><th>Action</th><th>Entity</th><th>Reason</th></tr></thead>
            <tbody>
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td>{new Date(log.timestampUtc).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</td>
                  <td>{log.userId}</td>
                  <td>{log.action}</td>
                  <td>{log.entityType} ({log.entityId})</td>
                  <td>{log.reason || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ComplianceDetailsDrawer
        shipmentId={selectedShipmentId}
        onClose={() => setSelectedShipmentId(null)}
        onUpdated={() => loadData(false)}
      />
    </div>
  );
}
