# BandBridge

## Messaging concurrency

Run a single BandBridge Node.js process for messaging and block changes. Sends,
blocks, and unblocks for the same two accounts run in queue order, regardless of
direction. A send holds its turn through MongoDB's insert result. A completed
block therefore prevents later sends while either participant's block remains.
Conversation history is retained. Unrelated pairs use independent queues.

The queue is local to one process. Multiple app instances and direct MongoDB
edits fall outside this guarantee. A database rejection releases the queue.
An operation that is still waiting for MongoDB keeps its turn until it settles.
If a connection fails before a write is acknowledged, the write outcome can be uncertain.
The existing standalone MongoDB deployment and collections work as before.

Run the deterministic concurrency regressions with
`node --test test/messagingConcurrency.test.js` while local MongoDB is running.
The tests create and remove an isolated database.
