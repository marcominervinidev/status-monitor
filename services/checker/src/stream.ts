import { setTimeout as sleep } from 'node:timers/promises';
import type { Redis } from 'ioredis';

/** A message nobody acknowledged for this long is taken over by another instance. */
const TAKE_OVER_AFTER_MS = 60_000;
/** Also the longest time a consumer needs to notice that it has to stop. */
const BLOCK_MS = 1_000;

/**
 * Removes a consumer that has nothing pending. Removing one also drops its
 * pending messages, so the check and the removal have to be one atomic step.
 */
const LEAVE_SCRIPT = `
  if #redis.call('XPENDING', KEYS[1], ARGV[1], '-', '+', 1, ARGV[2]) == 0 then
    redis.call('XGROUP', 'DELCONSUMER', KEYS[1], ARGV[1], ARGV[2])
  end`;
const LEAVE_TIMEOUT_MS = 500;

export interface StreamMessage {
  id: string;
  body: string;
}

export interface StreamConsumer {
  /** Waits for a message. Returns null once the signal is aborted. */
  next(signal: AbortSignal): Promise<StreamMessage | null>;
  ack(id: string): Promise<void>;
  /** Tidies up when the service stops; only a consumer without pending messages is removed. */
  leave(): Promise<void>;
}

export interface StreamOptions {
  /** For short commands. */
  redis: Redis;
  /** A connection of its own, because waiting for a message blocks it. */
  reader: Redis;
  stream: string;
  group: string;
  consumer: string;
}

/**
 * Reads a Redis stream as a member of a consumer group: every message goes to
 * one consumer and stays pending until it is acknowledged.
 */
export function createStreamConsumer(options: StreamOptions): StreamConsumer {
  const { redis, reader, stream, group, consumer } = options;
  let cursor = '0-0';

  async function takeOver(): Promise<StreamMessage | null> {
    const reply = await reader.xautoclaim(
      stream,
      group,
      consumer,
      TAKE_OVER_AFTER_MS,
      cursor,
      'COUNT',
      1,
    );
    const [next, entries] = reply as [string, unknown];
    cursor = next;
    return firstMessage(entries);
  }

  async function readNew(): Promise<StreamMessage | null> {
    const reply = (await reader.xreadgroup(
      'GROUP',
      group,
      consumer,
      'COUNT',
      1,
      'BLOCK',
      BLOCK_MS,
      'STREAMS',
      stream,
      '>',
    )) as [string, unknown][] | null;
    return firstMessage(reply?.[0]?.[1]);
  }

  async function createGroup(): Promise<void> {
    try {
      // From 0, not from now: messages may have arrived before the first consumer.
      await reader.xgroup('CREATE', stream, group, '0', 'MKSTREAM');
    } catch (error) {
      if (!isReply(error, 'BUSYGROUP')) throw error;
    }
  }

  return {
    async next(signal) {
      while (!signal.aborted) {
        try {
          const message = (await takeOver()) ?? (await readNew());
          if (message) return message;
        } catch (error) {
          // First start, or Redis came back empty.
          if (!isReply(error, 'NOGROUP')) throw error;
          await createGroup();
        }
      }
      return null;
    },

    async ack(id) {
      const replies = await redis.multi().xack(stream, group, id).xdel(stream, id).exec();
      const failure = replies?.find(([error]) => error)?.[0];
      if (failure) throw failure;
    },

    async leave() {
      // A name that stays behind does no harm, so neither a failure nor a delay matters.
      const left = redis.eval(LEAVE_SCRIPT, 1, stream, group, consumer).catch(() => {});
      await Promise.race([left, sleep(LEAVE_TIMEOUT_MS)]);
    },
  };
}

/** Entries look like [[id, [field, value, ...]], ...]; a deleted one has no fields. */
function firstMessage(entries: unknown): StreamMessage | null {
  const [entry] = (entries ?? []) as [string, string[] | null][];
  if (!entry) return null;
  const [id, fields] = entry;
  return { id, body: fields?.[1] ?? '' };
}

function isReply(error: unknown, code: string): boolean {
  return error instanceof Error && error.message.startsWith(code);
}
