import React, { useEffect, useState } from 'react';
import complianceService from '../../services/complianceService';

export default function ComplianceDetailsDrawer({ shipmentId, onClose, onUpdated }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [ewbForm, setEwbForm] = useState({
    eWayBillNumber: '',
    generatedAtUtc: new Date().toISOString().slice(0, 16),
    validUntilUtc: new Date(Date.now() + 86400000).toISOString().slice(0, 16),
    supplierGstin: '',
    recipientGstin: '',
    transporterName: '',
    transportMode: 'Road',
    vehicleNumber: '',
    approximateDistanceKm: 200,
    totalInvoiceValue: 65000,
  });
  const [docCategory, setDocCategory] = useState(1);
  const [docFile, setDocFile] = useState(null);

  const loadDetails = async () => {
    setLoading(true);
    try {
      const res = await complianceService.getShipmentDetails(shipmentId);
      setDetails(res.data);
    } catch {
      setErr('Could not load shipment compliance details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (shipmentId) loadDetails();
  }, [shipmentId]);

  const submitEwb = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await complianceService.registerEWayBill({
        ...ewbForm,
        shipmentId: Number(shipmentId),
        generatedAtUtc: new Date(ewbForm.generatedAtUtc).toISOString(),
        validUntilUtc: new Date(ewbForm.validUntilUtc).toISOString(),
        approximateDistanceKm: Number(ewbForm.approximateDistanceKm),
        totalInvoiceValue: Number(ewbForm.totalInvoiceValue),
        quantity: 1,
        unit: 'LOT',
        taxableValue: Number(ewbForm.totalInvoiceValue),
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 0,
      });
      await loadDetails();
      onUpdated?.();
    } catch (error) {
      setErr(error?.response?.data?.message || 'E-Way Bill registration failed.');
    }
  };

  const submitDocument = async (e) => {
    e.preventDefault();
    if (!docFile) return;
    setErr('');
    try {
      const fd = new FormData();
      fd.append('shipmentId', shipmentId);
      fd.append('category', docCategory);
      fd.append('file', docFile);
      await complianceService.uploadDocument(fd);
      setDocFile(null);
      await loadDetails();
      onUpdated?.();
    } catch (error) {
      setErr(error?.response?.data?.message || 'Document upload failed.');
    }
  };

  if (!shipmentId) return null;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', justifyContent: 'flex-end', zIndex: 1000 }}>
      <div style={{ width: '100%', maxWidth: '640px', background: '#0f172a', color: '#f8fafc', padding: '1.5rem', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3>Shipment #{shipmentId} — Compliance &amp; E-Way Bill</h3>
          <button onClick={onClose}>Close</button>
        </div>

        {err && <div style={{ color: '#f87171', border: '1px solid #f87171', padding: '0.6rem', borderRadius: '6px' }}>{err}</div>}
        {loading && <div>Loading details...</div>}

        {!loading && details && (
          <>
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'rgba(255,255,255,0.04)' }}>
              <strong>NIC/GSTN API Status:</strong>{' '}
              {details.providerConfigured ? 'Connected' : 'Manual Registration Mode (NIC API credentials not configured)'}
            </div>

            <div>
              <h4>Registered E-Way Bills</h4>
              {details.eWayBills.length === 0 ? <p style={{ opacity: 0.7 }}>No E-Way Bills registered yet.</p> : details.eWayBills.map((ewb) => (
                <div key={ewb.id} style={{ padding: '0.75rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', marginBottom: '0.5rem' }}>
                  <div><strong>{ewb.eWayBillNumber}</strong> — <span className={`status-pill status-${ewb.status}`}>{ewb.status}</span></div>
                  <div style={{ fontSize: '0.85rem', opacity: 0.8 }}>Vehicle: {ewb.vehicleNumber || 'N/A'} | Valid Until: {new Date(ewb.validUntilUtc).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</div>
                  {ewb.status === 'PendingVerification' && (
                    <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                      <button onClick={() => complianceService.verifyEWayBill(ewb.id, { approved: true }).then(() => { loadDetails(); onUpdated?.(); })}>Approve &amp; Activate</button>
                      <button onClick={() => complianceService.verifyEWayBill(ewb.id, { approved: false, reason: 'Details mismatch' }).then(() => { loadDetails(); onUpdated?.(); })}>Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <form onSubmit={submitEwb} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem', padding: '0.75rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <h4 style={{ gridColumn: '1 / -1', margin: 0 }}>Register Manual E-Way Bill</h4>
              <input required maxLength={12} placeholder="12-Digit EWB Number" value={ewbForm.eWayBillNumber} onChange={(e) => setEwbForm({ ...ewbForm, eWayBillNumber: e.target.value })} />
              <input placeholder="Vehicle Number (e.g. TN01AB1234)" value={ewbForm.vehicleNumber} onChange={(e) => setEwbForm({ ...ewbForm, vehicleNumber: e.target.value })} />
              <input placeholder="Supplier GSTIN" value={ewbForm.supplierGstin} onChange={(e) => setEwbForm({ ...ewbForm, supplierGstin: e.target.value })} />
              <input placeholder="Recipient GSTIN" value={ewbForm.recipientGstin} onChange={(e) => setEwbForm({ ...ewbForm, recipientGstin: e.target.value })} />
              <input type="datetime-local" value={ewbForm.generatedAtUtc} onChange={(e) => setEwbForm({ ...ewbForm, generatedAtUtc: e.target.value })} />
              <input type="datetime-local" value={ewbForm.validUntilUtc} onChange={(e) => setEwbForm({ ...ewbForm, validUntilUtc: e.target.value })} />
              <input type="number" placeholder="Distance (km)" value={ewbForm.approximateDistanceKm} onChange={(e) => setEwbForm({ ...ewbForm, approximateDistanceKm: e.target.value })} />
              <input type="number" placeholder="Invoice Value (INR)" value={ewbForm.totalInvoiceValue} onChange={(e) => setEwbForm({ ...ewbForm, totalInvoiceValue: e.target.value })} />
              <button type="submit" style={{ gridColumn: '1 / -1' }}>Submit for Verification</button>
            </form>

            <form onSubmit={submitDocument} style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', padding: '0.75rem', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px' }}>
              <h4 style={{ width: '100%', margin: 0 }}>Upload Supporting Document</h4>
              <select value={docCategory} onChange={(e) => setDocCategory(Number(e.target.value))}>
                <option value={1}>Tax Invoice</option>
                <option value={2}>E-Way Bill Copy</option>
                <option value={3}>Delivery Challan</option>
                <option value={4}>Lorry Receipt (LR)</option>
                <option value={6}>Packing List</option>
              </select>
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => setDocFile(e.target.files?.[0] || null)} />
              <button type="submit">Upload</button>
            </form>

            <div>
              <h4>Document Checklist</h4>
              {details.documents.map((d) => (
                <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
                  <span>{d.category}: {d.originalFileName} ({d.status})</span>
                  {d.status === 'Pending' && (
                    <div style={{ display: 'flex', gap: '0.4rem' }}>
                      <button onClick={() => complianceService.verifyDocument(d.id, { approved: true }).then(() => { loadDetails(); onUpdated?.(); })}>Verify</button>
                      <button onClick={() => complianceService.verifyDocument(d.id, { approved: false, reason: 'Illegible scan' }).then(() => { loadDetails(); onUpdated?.(); })}>Reject</button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
