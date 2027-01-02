// Temporary canary for the lint gate's baseline accounting (Main, 2 Jan 2027). It exists so the gate can
// be proved on the runner - a baseline entry that matches keeps the run green - instead of only being
// proved on an empty baseline, which hides the accounting bug rather than fixing it. Removed as soon as
// the runner's log has been read.
const canary = 1;
