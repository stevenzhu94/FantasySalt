/** Named bands of the Salt Score, lowest first, with the line shown under the score. */
const TIERS = [
  { min: 0, name: "Sugar-coated", tone: "good", line: "Your record is far better than your scores. Enjoy it while it lasts." },
  { min: 20, name: "Lucky", tone: "good", line: "You've won more than your scores earned." },
  { min: 40, name: "Fair shake", tone: "", line: "Your record is about what your scores earned." },
  { min: 60, name: "Salty", tone: "bad", line: "Your scores deserve a better record." },
  { min: 80, name: "Fully brined", tone: "bad", line: "Your scores deserve a much better record. Maximum salt." },
] as const;

export type SaltTier = (typeof TIERS)[number];

export const saltTier = (score: number): SaltTier => [...TIERS].reverse().find((t) => score >= t.min)!;

/**
 * Half-circle meter for the 0–100 Salt Score: the arc fills toward "Robbed" as the score rises.
 * Decorative; the number and tier beside it carry the meaning.
 */
export function SaltGauge({ score }: { score: number }) {
  const tier = saltTier(score);
  return (
    <div className={`salt-gauge ${tier.tone}`} aria-hidden="true">
      <svg viewBox="0 0 200 110">
        <path className="track" d="M 20 100 A 80 80 0 0 1 180 100" pathLength={100} />
        <path className="fill" d="M 20 100 A 80 80 0 0 1 180 100" pathLength={100} strokeDasharray={`${score} 100`} />
      </svg>
      <span className="salt-gauge-num">{score}</span>
      <span className="salt-gauge-ends"><span>Lucky</span><span>Robbed</span></span>
    </div>
  );
}
