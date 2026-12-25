import { ArrowLeft } from "lucide-react";
import { Button, Plate } from "../components/ui";
import { bn } from "../i18n/bn";

export function NotFoundPage() {
  return (
    <div className="sb-container-narrow">
      <Plate
        className="sb-stack"
        style={{ textAlign: "center", alignItems: "center", paddingTop: 28, paddingBottom: 28 }}
      >
        <p className="sb-notfound-code">{bn.notFound.code}</p>
        <h1 className="sb-t-page">{bn.notFound.title}</h1>
        <p className="sb-soft">{bn.notFound.description}</p>
        <Button
          variant="main"
          to="/"
          icon={<ArrowLeft size={22} aria-hidden="true" />}
        >
          {bn.notFound.backHome}
        </Button>
      </Plate>
    </div>
  );
}
