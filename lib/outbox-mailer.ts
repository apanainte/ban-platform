import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import { deliverPending, readMailConfig, type OutboxStore } from "./outbox-send";
import { createSecretClient } from "./supabase-secret";

// Sends the pending outbox emails, if sending is on. It never throws: the
// email is already in the outbox, so a failed send must not undo the action.
export async function sendPendingOutbox(): Promise<void> {
  const config = readMailConfig(process.env);
  if (!config) {
    return;
  }
  try {
    const transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.port === 465,
      auth: config.user ? { user: config.user, pass: config.password ?? "" } : undefined,
    });
    await deliverPending(
      supabaseStore(createSecretClient()),
      {
        async send(email) {
          await transport.sendMail(email);
        },
      },
      config.from,
    );
  } catch (error) {
    console.error("outbox send failed", error instanceof Error ? error.name : "error");
  }
}

function supabaseStore(secret: SupabaseClient): OutboxStore {
  return {
    async listPending(limit) {
      const { data, error } = await secret
        .from("outbox")
        .select("id, to_address, subject, body, created_at")
        .eq("delivery", "pending")
        .order("created_at", { ascending: true })
        .limit(limit);
      if (error) {
        throw error;
      }
      return (data ?? []).map((row) => ({
        id: row.id,
        toAddress: row.to_address,
        subject: row.subject,
        body: row.body,
        createdAt: new Date(row.created_at),
      }));
    },
    async claim(id) {
      const { data, error } = await secret
        .from("outbox")
        .update({ delivery: "sending" })
        .eq("id", id)
        .eq("delivery", "pending")
        .select("id");
      if (error) {
        throw error;
      }
      return (data ?? []).length === 1;
    },
    async finish(id, delivery, at) {
      const { error } = await secret
        .from("outbox")
        .update({ delivery, sent_at: delivery === "sent" ? at.toISOString() : null })
        .eq("id", id);
      if (error) {
        throw error;
      }
    },
  };
}
