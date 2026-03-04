import { useBuildStore, EQUIPMENT_SLOTS } from "../../store/buildStore";
import { useDataStore } from "../../store/dataStore";
import { type ItemSet } from "../../data/sets";
import { formatStat } from "../../utils/format";
import { getStatDisplayName } from "../../calc/stats";
import { RAW_ID_TO_NAME } from "../../data/parser";
import { GlassCard } from "../ui/GlassCard";

interface ActiveSet {
  set: ItemSet;
  equippedCount: number;
}

function useActiveSets(): ActiveSet[] {
  const equipment = useBuildStore((s) => s.equipment);
  const sets = useDataStore((s) => s.sets) || [];

  // Count how many items from each set are equipped
  const setCounts = new Map<string, number>();
  for (const slot of EQUIPMENT_SLOTS) {
    const item = equipment[slot];
    if (item?.set) {
      setCounts.set(item.set, (setCounts.get(item.set) || 0) + 1);
    }
  }

  // Build active set info
  const activeSets: ActiveSet[] = [];
  for (const [setName, count] of setCounts) {
    const setData = sets.find((s: ItemSet) => s.name === setName);
    if (!setData) continue;

    activeSets.push({
      set: setData,
      equippedCount: count,
    });
  }

  return activeSets;
}

export function ItemSetBonuses() {
  const activeSets = useActiveSets();

  if (activeSets.length === 0) return null;

  return (
    <GlassCard padding="sm">
      <h3 className="text-xs text-text-muted uppercase tracking-wider mb-2.5">
        Set Bonuses
      </h3>

      {(
        <div className="flex flex-col gap-2.5">
          {activeSets.map(({ set, equippedCount }) => (
            <div key={set.name}>
              {/* Set header */}
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm font-medium text-set-item">
                  {set.name}
                </span>
                <span className="text-[10px] text-text-muted">
                  {equippedCount}/{set.items.length} pieces
                </span>
              </div>

              {/* Bonus tiers */}
              <div className="flex flex-col gap-0.5">
                {set.bonuses.map((bonus) => {
                  const isActive = equippedCount >= bonus.requiredItems;
                  return (
                    <div
                      key={bonus.requiredItems}
                      className={`text-[11px] ${
                        isActive ? "text-text-primary" : "text-text-dim"
                      }`}
                    >
                      <span
                        className={`text-[10px] mr-1.5 ${
                          isActive ? "text-text-muted" : "text-text-dim"
                        }`}
                      >
                        ({bonus.requiredItems}pc)
                      </span>
                      {Object.entries(bonus.bonuses).map(
                        ([rawStat, value], i, arr) => {
                          const stat = RAW_ID_TO_NAME[rawStat] ?? rawStat
                          return (
                          <span key={rawStat}>
                            <span
                              className={
                                isActive
                                  ? value > 0
                                    ? "text-success"
                                    : "text-error"
                                  : ""
                              }
                            >
                              {formatStat(value)}
                            </span>
                            <span className="ml-0.5">
                              {getStatDisplayName(stat)}
                              {i < arr.length - 1 ? ", " : ""}
                            </span>
                          </span>
                          )
                        }
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}
