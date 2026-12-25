import { Camera } from "lucide-react";

interface PhotoPickerButtonProps {
  label: string;
  onClick: () => void;
}

export function PhotoPickerButton({ label, onClick }: PhotoPickerButtonProps) {
  return (
    <button type="button" onClick={onClick} className="sb-photo-pick">
      <Camera size={24} aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}
