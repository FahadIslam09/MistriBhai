interface CodeDisplayProps {
  code: string;
  digits?: 4 | 6;
  "data-testid"?: string;
  className?: string;
}

export function CodeDisplay({
  code,
  digits = 4,
  "data-testid": testId,
  className = "",
}: CodeDisplayProps) {
  const chars = code.slice(0, digits).split("");
  const spoken = chars.join(" ");

  // No space characters between spans: gap is CSS-only so textContent === "4827"
  // while role="img" + aria-label reads digits one by one to screen readers.
  return (
    <div
      data-testid={testId}
      role="img"
      aria-label={`কোড ${spoken}`}
      className={`sb-code ${digits === 6 ? "sb-code-six" : ""} ${className}`.trim()}
    >
      {chars.map((char, idx) => (
        <span key={idx}>{char}</span>
      ))}
    </div>
  );
}
