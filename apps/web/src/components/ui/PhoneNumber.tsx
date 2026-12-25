interface PhoneNumberProps {
  phone: string;
  className?: string;
}

export function PhoneNumber({ phone, className = "" }: PhoneNumberProps) {
  const clean = phone.trim();
  const partA = clean.slice(0, 5);
  const partB = clean.slice(5);

  // Grouped 5 + 6 using CSS gap (0.35em) with zero space characters so textContent stays clean.
  return (
    <span className={`sb-phone ${className}`.trim()}>
      <span>{partA}</span>
      {partB && <span>{partB}</span>}
    </span>
  );
}
