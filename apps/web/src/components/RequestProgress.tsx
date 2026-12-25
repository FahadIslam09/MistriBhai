import { bn } from "../i18n/bn";
import { Breakers } from "./ui";

interface RequestProgressProps {
  currentStep: 1 | 2 | 3 | 4;
}

export function RequestProgress({ currentStep }: RequestProgressProps) {
  const steps = bn.request.steps.map((s) => ({
    label: s.label,
    to: s.path,
  }));

  return (
    <Breakers
      steps={steps}
      currentStep={currentStep}
      navLabel="অনুরোধের ধাপ"
    />
  );
}
