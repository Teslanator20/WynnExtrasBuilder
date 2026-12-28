export const TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00', '#FF55FF'];
export const TIER_LABELS = ['0', 'I', 'II', 'III'];
export const TIER_NAMES = ['Common', 'Refined', 'Pristine', 'Flawless'];
export const MAT_TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00'];

export const POS_MOD_LABELS: Record<string, string> = {
	left: 'Left Neighbor',
	right: 'Right Neighbor',
	above: 'Above',
	under: 'Below',
	touching: 'Adjacent',
	notTouching: 'Non-Adjacent'
};

export function fmtVal(v: number) {
	return v > 0 ? `+${v}` : `${v}`;
}
