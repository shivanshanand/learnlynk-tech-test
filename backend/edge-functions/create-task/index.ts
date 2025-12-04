// LearnLynk Tech Test - Task 3: Edge Function create-task

// Deno + Supabase Edge Functions style
// Docs reference: https://supabase.com/docs/guides/functions

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

type CreateTaskPayload = {
  application_id: string;
  task_type: string;
  due_at: string;
};

const VALID_TYPES = ["call", "email", "review"];

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const body = (await req.json()) as Partial<CreateTaskPayload>;
    const { application_id, task_type, due_at } = body;

    // Validate required fields
    if (!application_id || !task_type || !due_at) {
      return new Response(
        JSON.stringify({ 
          error: "Missing required fields: application_id, task_type, due_at" 
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Validate task_type
    if (!VALID_TYPES.includes(task_type)) {
      return new Response(
        JSON.stringify({ 
          error: `Invalid task_type. Must be one of: ${VALID_TYPES.join(", ")}` 
        }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Validate due_at is a valid future timestamp
    const dueDate = new Date(due_at);
    const now = new Date();

    if (isNaN(dueDate.getTime())) {
      return new Response(
        JSON.stringify({ error: "Invalid due_at format. Must be a valid ISO 8601 timestamp" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    if (dueDate <= now) {
      return new Response(
        JSON.stringify({ error: "due_at must be in the future" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Get tenant_id from JWT (if available) or use a placeholder
    // In production, extract from auth header
    const authHeader = req.headers.get("Authorization");
    let tenant_id = "00000000-0000-0000-0000-000000000000"; // Default placeholder

    // If you want to extract from JWT, decode it here
    // For now, using placeholder for testing

    // Insert task into database
    const { data, error } = await supabase
      .from("tasks")
      .insert({
        application_id,
        type: task_type,
        due_at,
        tenant_id,
        status: "open",
        title: `${task_type.charAt(0).toUpperCase() + task_type.slice(1)} task`,
      })
      .select()
      .single();

    if (error) {
      console.error("Database error:", error);
      return new Response(
        JSON.stringify({ error: "Failed to create task", details: error.message }),
        {
          status: 500,
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // Emit Realtime broadcast event (optional but mentioned in PDF)
    try {
      await supabase.channel('tasks').send({
        type: 'broadcast',
        event: 'task.created',
        payload: { task_id: data.id, task_type, due_at }
      });
    } catch (broadcastError) {
      // Don't fail the request if broadcast fails
      console.error("Broadcast error:", broadcastError);
    }

    // Return success response
    return new Response(
      JSON.stringify({ success: true, task_id: data.id }),
      {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }
    );

  } catch (err) {
    console.error("Unexpected error:", err);
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
});
