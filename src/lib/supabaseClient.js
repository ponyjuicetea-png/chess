import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const hasSupabaseConfig = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = hasSupabaseConfig ? createClient(supabaseUrl, supabaseAnonKey) : null;

function requireSupabase() {
  if (!supabase) {
    throw new Error("Supabase 尚未設定");
  }
  return supabase;
}

export async function getCurrentSession() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  return data.session;
}

export function onAuthChange(callback) {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange((_event, session) => callback(session));
  return () => data.subscription.unsubscribe();
}

export async function signInWithEmail(email) {
  const client = requireSupabase();
  const { error } = await client.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: window.location.origin
    }
  });
  if (error) throw error;
}

export async function signInAnonymously() {
  const client = requireSupabase();
  const { data, error } = await client.auth.signInAnonymously({
    options: {
      data: {
        app: "wooden-xiangqi"
      }
    }
  });
  if (error) throw error;
  return data.session;
}

export async function ensureGuestSession() {
  const session = await getCurrentSession();
  if (session) return session;
  return signInAnonymously();
}

export async function signOut() {
  const client = requireSupabase();
  const { error } = await client.auth.signOut();
  if (error) throw error;
}

export async function invokeValidateMove(payload) {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke("validate-move", {
    body: payload
  });
  if (error) throw error;
  return data;
}

export async function createOnlineGame({ ownerId, board }) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("games")
    .insert({
      host_id: ownerId,
      board,
      turn: "red",
      status: "playing"
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function loadOnlineGame(gameId) {
  const client = requireSupabase();
  const { data, error } = await client.from("games").select("*").eq("id", gameId).single();
  if (error) throw error;
  return data;
}

export async function joinOnlineGame(gameId, userId) {
  const client = requireSupabase();
  const current = await loadOnlineGame(gameId);

  if (current.host_id === userId || current.guest_id === userId) {
    return current;
  }

  if (current.guest_id) {
    throw new Error("這個房間已經有兩位玩家");
  }

  const { data, error } = await client
    .from("games")
    .update({ guest_id: userId, updated_at: new Date().toISOString() })
    .eq("id", gameId)
    .is("guest_id", null)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function recordOnlineMove({ gameId, actorId, move, result, turnBefore }) {
  const client = requireSupabase();
  const status = result.status?.winner ? "finished" : result.status?.state ?? "playing";

  const { error: moveError } = await client.from("moves").insert({
    game_id: gameId,
    actor_id: actorId,
    move,
    piece: result.moveRecord?.piece ?? null,
    captured: result.captured ?? null,
    notation: result.moveRecord?.notation ?? null,
    board_after: result.board,
    turn_before: turnBefore,
    turn_after: result.nextTurn
  });

  if (moveError) throw moveError;

  const { error: gameError } = await client
    .from("games")
    .update({
      board: result.board,
      turn: result.nextTurn,
      status,
      winner: result.status?.winner ?? null,
      updated_at: new Date().toISOString()
    })
    .eq("id", gameId);

  if (gameError) throw gameError;
}

export function subscribeToGameMoves(gameId, onMove) {
  const client = requireSupabase();
  const channel = client
    .channel(`xiangqi-game-${gameId}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "moves",
        filter: `game_id=eq.${gameId}`
      },
      (payload) => onMove(payload.new)
    )
    .subscribe();

  return () => {
    client.removeChannel(channel);
  };
}
