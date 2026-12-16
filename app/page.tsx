export default function Home() {
  const links = [
    ["/karthik", "Karthik: every trade, reason and cost"],
    ["/family/1", "Representative family 1 of 14"],
    ["/anand", "Mr Anand: overall summary"],
    ["/health", "System health"],
  ];
  return (
    <main style={{ maxWidth: 560, margin: "40px auto", padding: "0 16px", fontFamily: "system-ui, sans-serif" }}>
      <h1>Anchorline Capital pilot</h1>
      <p>News-driven paper trading. Pretend money only.</p>
      <ul>
        {links.map(([href, label]) => (
          <li key={href} style={{ margin: "10px 0" }}><a href={href}>{label}</a></li>
        ))}
      </ul>
    </main>
  );
}
