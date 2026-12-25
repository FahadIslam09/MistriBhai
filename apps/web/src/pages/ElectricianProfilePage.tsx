import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, UserCheck } from "lucide-react";
import {
  formatBangladeshDate,
  toBanglaDigits,
  type ElectricianProfileDto,
  type ProblemTypeDto,
} from "@mistribhai/shared";
import {
  Badge,
  Bill,
  Button,
  ElectricianSummary,
  ErrorPlate,
  LoadingPlate,
  Plate,
  StarRatingRow,
  TextLink,
} from "../components/ui";
import {
  isStep1Complete,
  isStep2Complete,
  useRequestDraft,
} from "../context/RequestDraftContext";
import { bn } from "../i18n/bn";
import { apiFetch } from "../lib/api";

export function ElectricianProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { draft, updateDraft } = useRequestDraft();
  const navigate = useNavigate();

  const [electrician, setElectrician] = useState<ElectricianProfileDto | null>(
    null
  );
  const [problemTypes, setProblemTypes] = useState<ProblemTypeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadProfile = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const [profRes, catRes] = await Promise.all([
        apiFetch<{ electrician: ElectricianProfileDto }>(
          `/api/electricians/${encodeURIComponent(id)}`
        ),
        apiFetch<{ problemTypes: ProblemTypeDto[] }>("/api/catalog"),
      ]);
      setElectrician(profRes.electrician);
      setProblemTypes(catRes.problemTypes);
    } catch (err) {
      setError(err instanceof Error ? err.message : bn.common.networkError);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  function handleRequestElectrician() {
    if (!electrician) return;
    updateDraft({ electricianId: electrician.id });
    if (isStep1Complete(draft) && isStep2Complete(draft)) {
      navigate("/request/confirm");
    } else if (!isStep1Complete(draft)) {
      navigate("/request/problem");
    } else {
      navigate("/request/location");
    }
  }

  if (loading) {
    return (
      <div className="sb-container-medium">
        <LoadingPlate />
      </div>
    );
  }

  if (error || !electrician) {
    return (
      <div className="sb-container-medium">
        <ErrorPlate
          message={error || bn.notFound.title}
          onRetry={() => void loadProfile()}
          action={
            <Button variant="quiet" to="/">
              {bn.notFound.backHome}
            </Button>
          }
        />
      </div>
    );
  }

  const skillNameMap = new Map(problemTypes.map((p) => [p.id, p.nameBn]));

  return (
    <div className="sb-container-medium sb-stack-plates">
      <div>
        <TextLink
          onClick={() => navigate(-1)}
          icon={<ArrowLeft size={20} aria-hidden="true" />}
        >
          {bn.common.back}
        </TextLink>
      </div>

      {/* Electrician summary plate with main CTA */}
      <Plate className="sb-stack">
        <ElectricianSummary
          name={electrician.name}
          photoUrl={electrician.photoUrl}
          isVerified={electrician.isVerified}
          isSample={electrician.isSample}
          ratingAverage={electrician.ratingAverage}
          ratingCount={electrician.ratingCount}
          yearsExperience={electrician.yearsExperience}
          avatarSize="lg"
          showMetaRow
        />

        <Bill
          facts
          rows={[
            { label: bn.common.visitFee, amount: electrician.visitFeeTk },
          ]}
        />
        <p className="sb-small sb-soft">{bn.messages.visitFeeNote}</p>

        <Button
          variant="main"
          icon={<UserCheck size={23} aria-hidden="true" />}
          onClick={handleRequestElectrician}
        >
          {bn.request.profile.requestThis}
        </Button>
      </Plate>

      {/* Skills as plain badges */}
      <Plate title={bn.request.profile.skillsTitle}>
        <div className="sb-wrap">
          {electrician.skills.map((skillId) => (
            <Badge key={skillId}>{skillNameMap.get(skillId) ?? skillId}</Badge>
          ))}
        </div>
      </Plate>

      {/* Reviews in one plate separated by lines */}
      <Plate
        title={`${bn.request.profile.reviewsTitle} (${toBanglaDigits(
          electrician.reviews.length
        )})`}
      >
        {electrician.reviews.length === 0 ? (
          <p className="sb-soft">{bn.request.profile.noReviews}</p>
        ) : (
          <div className="sb-divider-list">
            {electrician.reviews.map((rev) => (
              <article key={rev.id} className="sb-stack" style={{ gap: 8 }}>
                <div className="sb-between">
                  <span className="sb-wrap" style={{ gap: 8 }}>
                    <strong>{rev.reviewerName}</strong>
                    {rev.isSample && (
                      <Badge tone="warn">{bn.common.sampleData}</Badge>
                    )}
                  </span>
                  <span className="sb-small sb-soft">
                    {formatBangladeshDate(rev.createdAt)}
                  </span>
                </div>

                <StarRatingRow stars={rev.stars} />

                {rev.tags.length > 0 && (
                  <div className="sb-wrap">
                    {rev.tags.map((tag) => (
                      <Badge key={tag} tone="good">
                        {bn.reviewTags[tag] ?? tag}
                      </Badge>
                    ))}
                  </div>
                )}

                {rev.comment && <p>{rev.comment}</p>}
              </article>
            ))}
          </div>
        )}
      </Plate>
    </div>
  );
}
