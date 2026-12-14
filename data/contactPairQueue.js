const pendingPairs = new Map();

// Both directions of a contact pair join the same process-local FIFO queue.
export async function runForContactPair(firstId, secondId, operation) {
  const key = [firstId.toHexString(), secondId.toHexString()].sort().join(':');
  const previous = pendingPairs.get(key);
  let release;
  const turn = new Promise((resolve) => { release = resolve; });
  pendingPairs.set(key, turn);

  try {
    await previous;
    return await operation();
  } finally {
    if (pendingPairs.get(key) === turn) pendingPairs.delete(key);
    release();
  }
}
