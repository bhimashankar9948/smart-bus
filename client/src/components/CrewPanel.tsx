import { useState } from 'react';
import { api } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Card, errText } from './common';

export default function CrewPanel() {
  const { user } = useAuth();
  const [pct, setPct] = useState(50);
  const [msg, setMsg] = useState('');

  if (!user?.assignedBusId) return <Card title="Crew report"><p className="text-sm text-slate-500">No bus is assigned to your account.</p></Card>;

  async function send() {
    try {
      await api(`/buses/${user!.assignedBusId}/occupancy`, { method: 'POST', body: { occupancyPct: pct } });
      setMsg('Reported. Students now see your figure labelled DRIVER REPORTED for 15 minutes.');
    } catch (e) { setMsg(errText(e)); }
  }
  return (
    <Card title="Report how full your bus is">
      <label className="block text-sm">Occupancy: <b>{pct}%</b>
        <input className="mt-2 w-full" type="range" min={0} max={100} step={5} value={pct} onChange={(e) => setPct(Number(e.target.value))} />
      </label>
      <button className="mt-3 rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700" onClick={send}>Send report</button>
      {msg && <p className="mt-2 text-sm text-slate-700" role="status">{msg}</p>}
    </Card>
  );
}
