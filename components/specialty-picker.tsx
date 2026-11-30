import { Chip } from "@/components/ui";
import { MAX_OTHER_SPECIALTIES, SPECIALTIES } from "@/lib/domain";

/**
 * Spécialités : la liste du site, plus un bouton « Autre » qui ouvre jusqu'à 3 champs libres (spécialités absentes
 * de la liste). Fonctionne sans JavaScript (<details>), ouvert d'office quand des spécialités « Autre » existent.
 */
export function SpecialtyPicker({
  selected,
  label,
  t,
}: {
  selected: string[];
  label: (specialty: string) => string;
  t: { other: string; otherHint: string; otherField: (n: number) => string; otherPlaceholder: string };
}) {
  const customs = selected.filter((x) => !SPECIALTIES.includes(x));
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="chips">
        {SPECIALTIES.map((sp) => (
          <Chip key={sp} name="specialties" value={sp} checked={selected.includes(sp)}>
            {label(sp)}
          </Chip>
        ))}
      </div>
      <details className="other-specs" open={customs.length > 0}>
        <summary className="clay s chip">{t.other}</summary>
        <div className="stack" style={{ gap: 8, paddingTop: 10 }}>
          <span className="muted small">{t.otherHint}</span>
          <div className="fgrid3">
            {Array.from({ length: MAX_OTHER_SPECIALTIES }, (_, i) => (
              <label key={i} className="field">
                <input className="input" name="otherSpecialty" maxLength={40} defaultValue={customs[i] ?? ""} placeholder={t.otherPlaceholder} aria-label={t.otherField(i + 1)} />
              </label>
            ))}
          </div>
        </div>
      </details>
    </div>
  );
}
