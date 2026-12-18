const proposals = [];

export async function listProposals() {
  return proposals;
}

export async function createProposal(payload) {
  if (!payload || !payload.estimatedDuration) {
    const error = new Error("Estimated duration is required");
    error.status = 400;
    throw error;
  }
  const proposal = { id: `prp_${Date.now()}`, ...payload };
  proposals.push(proposal);
  return proposal;
}