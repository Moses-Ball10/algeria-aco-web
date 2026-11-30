export default function EventLog({ log }) {
  return (
    <div className="card log">
      <h3>Events</h3>
      <ul>
        {[...log].reverse().map((l, k) => (
          <li key={`${l.t}-${k}`} className={/CLOSED|slower/.test(l.text) ? "bad" : /Repaired|new plan/.test(l.text) ? "good" : ""}>
            {l.text}
          </li>
        ))}
        {log.length === 0 && <li className="muted">Nothing yet.</li>}
      </ul>
    </div>
  );
}
