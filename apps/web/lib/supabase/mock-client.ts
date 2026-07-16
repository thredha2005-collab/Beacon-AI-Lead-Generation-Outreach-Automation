/* eslint-disable @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars, @typescript-eslint/no-require-imports */

// Safe server-only fs/path helper — never called in the browser
function getServerFS() {
  if (typeof window !== 'undefined') return null;
  const fs = require('fs') as typeof import('fs');
  const path = require('path') as typeof import('path');
  return { fs, path };
}

// Global mock emitter for local realtime events — use a simple browser-safe emitter
class SimpleEmitter {
  private listeners: Record<string, Array<(payload: any) => void>> = {};
  setMaxListeners(_n: number) {}
  on(event: string, cb: (payload: any) => void) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
  }
  off(event: string, cb: (payload: any) => void) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(l => l !== cb);
  }
  emit(event: string, payload: any) {
    (this.listeners[event] || []).forEach((cb) => cb(payload));
  }
}
export const mockRealtimeEmitter = new SimpleEmitter();

export interface DBState {
  business_profiles: any[];
  users: any[];
  leads: any[];
  lead_research: any[];
  campaigns: any[];
  messages: any[];
  crm_records: any[];
  agent_logs: any[];
  optimization_reports: any[];
}

export function loadDB(): DBState {
  if (typeof window !== 'undefined') {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', '/api/supabase-mock', false);
      xhr.send();
      if (xhr.status === 200) {
        return JSON.parse(xhr.responseText);
      }
    } catch (e) {
      console.error('Failed to sync load mock DB from API', e);
    }
    return {
      business_profiles: [],
      users: [],
      leads: [],
      lead_research: [],
      campaigns: [],
      messages: [],
      crm_records: [],
      agent_logs: [],
      optimization_reports: [],
    };
  }

  const server = getServerFS();
  if (!server) {
    // Fallback if somehow reached in browser
    return { business_profiles: [], users: [], leads: [], lead_research: [], campaigns: [], messages: [], crm_records: [], agent_logs: [], optimization_reports: [] };
  }
  const { fs, path } = server;
  const dbFile = path.join(process.cwd(), 'supabase-db-mock.json');

  if (!fs.existsSync(dbFile)) {
    const initialState: DBState = {
      business_profiles: [],
      users: [
        {
          id: 'd3b07384-d113-4ec5-a587-f13cf7001234',
          role: 'owner',
          active_business_profile_id: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        }
      ],
      leads: [],
      lead_research: [],
      campaigns: [],
      messages: [],
      crm_records: [],
      agent_logs: [],
      optimization_reports: [],
    };
    fs.writeFileSync(dbFile, JSON.stringify(initialState, null, 2), 'utf8');
    return initialState;
  }
  try {
    return JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  } catch {
    return {
      business_profiles: [],
      users: [],
      leads: [],
      lead_research: [],
      campaigns: [],
      messages: [],
      crm_records: [],
      agent_logs: [],
      optimization_reports: [],
    };
  }
}

export function saveDB(state: DBState) {
  if (typeof window !== 'undefined') {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/supabase-mock', false);
      xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(JSON.stringify(state));
    } catch (e) {
      console.error('Failed to sync save mock DB via API', e);
    }
    return;
  }

  const server = getServerFS();
  if (!server) return;
  const { fs, path } = server;
  const dbFile = path.join(process.cwd(), 'supabase-db-mock.json');
  fs.writeFileSync(dbFile, JSON.stringify(state, null, 2), 'utf8');
}

function getActiveProfileId(db: DBState): string | null {
  const user = (db.users || []).find((u) => u.id === 'd3b07384-d113-4ec5-a587-f13cf7001234');
  return user ? user.active_business_profile_id : null;
}

class MockQueryBuilder {
  private table: string;
  private filters: Array<(item: any) => boolean> = [];
  private updateData: any = null;
  private insertData: any = null;
  private deleteOperation = false;
  private isSingle = false;
  private isMaybeSingle = false;
  private orderColumn: string | null = null;
  private orderAscending = true;

  constructor(table: string) {
    this.table = table;
  }

  select(_columns = '*') {
    return this;
  }

  insert(data: any | any[]) {
    this.insertData = data;
    return this;
  }

  update(data: any) {
    this.updateData = data;
    return this;
  }

  delete() {
    this.deleteOperation = true;
    return this;
  }

  eq(column: string, value: any) {
    this.filters.push((item) => item[column] === value);
    return this;
  }

  match(query: Record<string, any>) {
    this.filters.push((item) => {
      return Object.entries(query).every(([key, val]) => item[key] === val);
    });
    return this;
  }

  filter(column: string, operator: string, value: any) {
    if (operator === 'in') {
      const cleanVal = String(value).replace(/[()]/g, '');
      const list = cleanVal.split(',').map((v) => v.trim().replace(/^['"]|['"]$/g, ''));
      this.filters.push((item) => list.includes(String(item[column])));
    } else if (operator === 'gte') {
      this.filters.push((item) => Number(item[column]) >= Number(value));
    } else if (operator === 'lte') {
      this.filters.push((item) => Number(item[column]) <= Number(value));
    } else {
      this.filters.push((item) => String(item[column]) === String(value));
    }
    return this;
  }

  single() {
    this.isSingle = true;
    return this;
  }

  maybeSingle() {
    this.isMaybeSingle = true;
    return this;
  }

  order(column: string, options?: { ascending?: boolean }) {
    this.orderColumn = column;
    this.orderAscending = options?.ascending !== false;
    return this;
  }

  async then(resolve: any) {
    const db = loadDB();

    // 1. INSERT OPERATION
    if (this.insertData) {
      const rows = Array.isArray(this.insertData) ? this.insertData : [this.insertData];
      const inserted: any[] = [];

      if (!(db as any)[this.table]) {
        (db as any)[this.table] = [];
      }

      try {
        rows.forEach((row) => {
          const newRow = {
            id: row.id || Math.random().toString(36).substr(2, 9),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...row,
          };

          if (this.table === 'leads') {
            const duplicate = (db.leads || []).find(
              (l) => l.business_profile_id === newRow.business_profile_id && l.email === newRow.email
            );
            if (duplicate) {
              throw new Error(`Duplicate import: Lead with email ${newRow.email} already exists under business profile ${newRow.business_profile_id}`);
            }
          }

          (db as any)[this.table].push(newRow);
          inserted.push(newRow);

          mockRealtimeEmitter.emit(this.table, {
            eventType: 'INSERT',
            new: newRow,
            old: null,
          });
        });

        saveDB(db);
        
        if (this.isSingle) {
          return resolve({ data: inserted[0] || null, error: null });
        }
        if (this.isMaybeSingle) {
          return resolve({ data: inserted[0] || null, error: null });
        }
        return resolve({ data: inserted, error: null });
      } catch (err: any) {
        return resolve({ data: null, error: err });
      }
    }

    let tableRows = (db as any)[this.table] || [];

    // Simulate Row-Level Security (RLS) based on active profile id
    const activeProfileId = getActiveProfileId(db);
    if (activeProfileId) {
      if (['leads', 'agent_logs', 'optimization_reports', 'campaigns'].includes(this.table)) {
        tableRows = tableRows.filter((row: any) => row.business_profile_id === activeProfileId);
      } else if (['lead_research', 'messages', 'crm_records'].includes(this.table)) {
        const leadIds = (db.leads || [])
          .filter((l: any) => l.business_profile_id === activeProfileId)
          .map((l: any) => l.id);
        tableRows = tableRows.filter((row: any) => leadIds.includes(row.lead_id));
      } else if (this.table === 'business_profiles') {
        tableRows = tableRows.filter((row: any) => row.id === activeProfileId);
      }
    }

    // Filter matching rows
    const matchingIndices: number[] = [];
    tableRows.forEach((row: any, idx: number) => {
      const matches = this.filters.every((filter) => filter(row));
      if (matches) {
        matchingIndices.push(idx);
      }
    });

    // 2. DELETE OPERATION
    if (this.deleteOperation) {
      const deleted = matchingIndices.map((idx) => tableRows[idx]);
      (db as any)[this.table] = tableRows.filter((_: any, idx: number) => !matchingIndices.includes(idx));
      saveDB(db);
      
      deleted.forEach((oldRow) => {
        mockRealtimeEmitter.emit(this.table, {
          eventType: 'DELETE',
          new: null,
          old: oldRow,
        });
      });

      return resolve({ data: deleted, error: null });
    }

    // 3. UPDATE OPERATION
    if (this.updateData) {
      const updated = matchingIndices.map((idx) => {
        const oldRow = { ...tableRows[idx] };
        const row = tableRows[idx];
        Object.assign(row, this.updateData, { updated_at: new Date().toISOString() });
        
        mockRealtimeEmitter.emit(this.table, {
          eventType: 'UPDATE',
          new: row,
          old: oldRow,
        });

        // Trigger dispatch if approved on server-side MockSupabaseClient direct write
        if (this.table === 'messages' && this.updateData.approval_status === 'approved' && oldRow.approval_status !== 'approved') {
          if (typeof window === 'undefined') {
            console.log(`[MOCK CLIENT SERVER] Message ${row.id} approved. Triggering dispatch...`);
            const { triggerMessageDispatch } = require('../services/platform-service');
            triggerMessageDispatch(row.id).catch((err: any) => console.error('[MOCK CLIENT SERVER] Dispatch error:', err));
          }
        }

        return row;
      });
      saveDB(db);

      if (this.isSingle) {
        return resolve({ data: updated[0] || null, error: null });
      }
      if (this.isMaybeSingle) {
        return resolve({ data: updated[0] || null, error: null });
      }
      return resolve({ data: updated, error: null });
    }

    // 4. SELECT OPERATION
    let matchingRows = matchingIndices.map((idx) => tableRows[idx]);

    if (this.orderColumn) {
      matchingRows.sort((a, b) => {
        const valA = a[this.orderColumn!];
        const valB = b[this.orderColumn!];
        if (valA === valB) return 0;
        if (valA === undefined || valA === null) return 1;
        if (valB === undefined || valB === null) return -1;
        
        let comparison = 0;
        if (typeof valA === 'string' && typeof valB === 'string') {
          comparison = valA.localeCompare(valB);
        } else {
          comparison = valA < valB ? -1 : 1;
        }
        
        return this.orderAscending ? comparison : -comparison;
      });
    }
    
    if (this.isSingle) {
      return resolve({ data: matchingRows[0] || null, error: matchingRows.length === 0 ? new Error('No rows found') : null });
    }

    if (this.isMaybeSingle) {
      return resolve({ data: matchingRows[0] || null, error: null });
    }

    return resolve({ data: matchingRows, error: null });
  }
}

class MockChannel {
  private topic: string;
  private watcher: any = null;
  private callbacks: Array<{ table: string; wrapper: (payload: any) => void }> = [];

  constructor(topic: string) {
    this.topic = topic;
  }

  on(type: string, filter: { event: string; schema: string; table: string }, callback: (payload: any) => void) {
    const wrapper = (payload: any) => {
      if (filter.event === '*' || filter.event === payload.eventType) {
        callback(payload);
      }
    };
    mockRealtimeEmitter.on(filter.table, wrapper);
    this.callbacks.push({ table: filter.table, wrapper });
    return this;
  }

  subscribe() {
    console.log(`[REALTIME] Subscribed to mock channel: ${this.topic}`);

    if (typeof window === 'undefined') {
      let lastState = loadDB();
      try {
        const server = getServerFS();
        if (!server) return this;
        const { fs, path } = server;
        const dbFile = path.join(process.cwd(), 'supabase-db-mock.json');

        this.watcher = fs.watch(dbFile, (event: any) => {
          if (event === 'change') {
            setTimeout(() => {
              try {
                const currentState = loadDB();
                const tables = ['leads', 'messages', 'agent_logs'] as const;

                tables.forEach((table) => {
                  const oldList = lastState[table] || [];
                  const newList = currentState[table] || [];

                  if (newList.length > oldList.length) {
                    newList.slice(oldList.length).forEach((newItem) => {
                      mockRealtimeEmitter.emit(table, {
                        eventType: 'INSERT',
                        new: newItem,
                        old: null,
                      });
                    });
                  }

                  newList.forEach((newItem, idx) => {
                    const oldItem = oldList[idx];
                    if (oldItem && JSON.stringify(newItem) !== JSON.stringify(oldItem)) {
                      mockRealtimeEmitter.emit(table, {
                        eventType: 'UPDATE',
                        new: newItem,
                        old: oldItem,
                      });
                    }
                  });
                });
                
                lastState = currentState;
              } catch (e) {
                // Ignore transient read errors
              }
            }, 100);
          }
        });
      } catch (err) {
        console.error('[REALTIME] Watcher startup failed', err);
      }
    }

    return this;
  }

  unsubscribe() {
    this.callbacks.forEach(({ table, wrapper }) => {
      mockRealtimeEmitter.off(table, wrapper);
    });
    this.callbacks = [];
    if (this.watcher) {
      this.watcher.close();
    }
  }
}

export class MockSupabaseClient {
  from(table: string) {
    return new MockQueryBuilder(table);
  }

  channel(topic: string) {
    return new MockChannel(topic);
  }

  removeChannel(channel: any) {
    if (channel && typeof channel.unsubscribe === 'function') {
      channel.unsubscribe();
    }
  }
  
  auth = {
    getUser: async () => {
      return {
        data: {
          user: {
            id: 'd3b07384-d113-4ec5-a587-f13cf7001234',
            email: 'test@example.com',
            user_metadata: { full_name: 'Test Owner' },
            created_at: new Date().toISOString(),
          },
        },
        error: null,
      };
    },
    signInWithPassword: async (credentials: any) => {
      return { data: { user: { id: 'd3b07384-d113-4ec5-a587-f13cf7001234', email: credentials.email } }, error: null };
    },
    signUp: async (credentials: any) => {
      return { data: { user: { id: 'd3b07384-d113-4ec5-a587-f13cf7001234', email: credentials.email } }, error: null };
    },
    signOut: async () => {
      return { error: null };
    },
  };
}
