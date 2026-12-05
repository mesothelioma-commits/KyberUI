/** Pure, shared approved Kyber Crystal Resonance dice progression. No eligibility or runtime mutation. */
export const diceAt = l => l >= 19 ? [3, 'd6'] : l >= 12 ? [2, 'd6'] : l >= 4 ? [1, 'd6'] : [1, 'd4'];
