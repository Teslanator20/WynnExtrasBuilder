import { useBuildStore, EQUIPMENT_SLOTS } from "../../store/buildStore";
import { useDataStore } from "../../store/dataStore";
import { getActiveSetBonuses, type ItemSet } from "../../data/sets";
import { formatStat } from "../../utils/format";
import { GlassCard } from "../ui/GlassCard";

interface ActiveSet {
  set: ItemSet;
  equippedCount: number;
  activeBonuses: Record<string, number>;
}

function useActiveSets(): ActiveSet[] {
  const equipment = useBuildStore((s) => s.equipment);
  const sets = useDataStore((s) => s.sets);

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
    const setData = sets.find((s) => s.name === setName);
    if (!setData) continue;

    const activeBonuses = getActiveSetBonuses(setData, count);
    activeSets.push({
      set: setData,
      equippedCount: count,
      activeBonuses,
    });
  }

  return activeSets;
}

export function ItemSetBonuses() {
  const activeSets = useActiveSets();

  return (
    <GlassCard padding="sm">
      <h3 className="text-sm font-medium text-text-secondary mb-2.5">
        Set Bonuses
      </h3>

      {activeSets.length === 0 ? (
        <p className="text-xs text-text-muted">No set bonuses active</p>
      ) : (
        <div className="flex flex-col gap-2.5">
          {activeSets.map(({ set, equippedCount, activeBonuses }) => (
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
                        ([stat, value], i, arr) => (
                          <span key={stat}>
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
                              {stat}
                              {i < arr.length - 1 ? ", " : ""}
                            </span>
                          </span>
                        )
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
