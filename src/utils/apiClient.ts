import { ChallengeMode, normalizeTickDates, normalizeTickedDays } from './savingsMath';
import { SavingsBox } from './storage';
import { supabase } from './supabaseClient';

interface BoxRow {
  id: string;
  user_id: string;
  name: string;
  mode: string;
  goal: number;
  status: string;
  ticked_days: number[];
  tick_dates: Record<string, string>;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

function rowToBox(row: BoxRow): SavingsBox {
  const mode: ChallengeMode = row.mode === '52_weeks' ? '52_weeks' : '100_days';
  const tickedDays = normalizeTickedDays(row.ticked_days, mode);
  const tickDates = normalizeTickDates(row.tick_dates, tickedDays);
  const status =
    row.status === 'completed' || row.status === 'archived' ? row.status : 'active';

  return {
    id: row.id,
    name: row.name,
    mode,
    goal: row.goal,
    status,
    tickedDays,
    tickDates,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function boxToPayload(box: SavingsBox) {
  return {
    id: box.id,
    name: box.name,
    mode: box.mode,
    goal: box.goal,
    status: box.status,
    ticked_days: box.tickedDays,
    tick_dates: box.tickDates,
    completed_at: box.completedAt,
    updated_at: box.updatedAt || new Date().toISOString(),
  };
}

export async function fetchUserBoxes(): Promise<SavingsBox[]> {
  const { data, error } = await supabase
    .from('savings_boxes')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }
  return ((data ?? []) as BoxRow[]).map(rowToBox);
}

export async function createUserBox(box: SavingsBox): Promise<SavingsBox> {
  const { data, error } = await supabase
    .from('savings_boxes')
    .insert(boxToPayload(box))
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return rowToBox(data as BoxRow);
}

export async function updateUserBox(box: SavingsBox): Promise<SavingsBox> {
  const { data, error } = await supabase
    .from('savings_boxes')
    .update({
      name: box.name,
      mode: box.mode,
      goal: box.goal,
      status: box.status,
      ticked_days: box.tickedDays,
      tick_dates: box.tickDates,
      completed_at: box.completedAt,
      updated_at: new Date().toISOString(),
    })
    .eq('id', box.id)
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }
  return rowToBox(data as BoxRow);
}

export async function deleteUserBox(boxId: string): Promise<void> {
  const { error } = await supabase
    .from('savings_boxes')
    .delete()
    .eq('id', boxId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function importUserBoxes(boxes: SavingsBox[]): Promise<SavingsBox[]> {
  if (boxes.length === 0) {
    return fetchUserBoxes();
  }
  const { error } = await supabase
    .from('savings_boxes')
    .upsert(boxes.map(boxToPayload), { onConflict: 'id' });

  if (error) {
    throw new Error(error.message);
  }
  return fetchUserBoxes();
}
