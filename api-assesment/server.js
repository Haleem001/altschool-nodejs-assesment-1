import http from 'http';
import fs from 'fs/promises';
import path from 'path';

const PORT = process.env.PORT || 3000;
const dataFile = path.resolve(process.cwd(), 'data.json');

async function ensureDataFile() {
  try {
    await fs.access(dataFile);
  } catch {
    await fs.writeFile(dataFile, '[]', 'utf-8');
  }
}

async function readAll() {
  await ensureDataFile();
  const text = await fs.readFile(dataFile, 'utf-8');
  try {
    const arr = JSON.parse(text);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function writeAll(items) {
  const tmp = `${dataFile}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(items, null, 2), 'utf-8');
  await fs.rename(tmp, dataFile);
}

function send(res, code, payload) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.end(JSON.stringify(payload));
}

function parseUrl(url) {
  const { pathname } = new URL(url, 'http://localhost');
  return pathname.split('/').filter(Boolean);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf-8');
  return raw ? JSON.parse(raw) : {};
}

function validateCreate({ name, price, size }) {
  const errors = [];
  if (typeof name !== 'string' || !name.trim()) errors.push('name must be a non-empty string');
  if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) errors.push('price must be a non-negative number');
  const s = String(size).toLowerCase();
  if (!['s', 'm', 'l'].includes(s)) errors.push("size must be one of 's','m','l'");
  return { valid: errors.length === 0, errors };
}

function validateUpdate(update) {
  const errors = [];
  if ('name' in update && (typeof update.name !== 'string' || !update.name.trim())) errors.push('name must be a non-empty string');
  if ('price' in update && (typeof update.price !== 'number' || !Number.isFinite(update.price) || update.price < 0)) errors.push('price must be a non-negative number');
  if ('size' in update && !['s', 'm', 'l'].includes(String(update.size).toLowerCase())) errors.push("size must be one of 's','m','l'");
  if (!('name' in update) && !('price' in update) && !('size' in update)) errors.push('no valid fields to update');
  return { valid: errors.length === 0, errors };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  
  let parts;
  try { 
    parts = parseUrl(req.url); 
  } catch { 
    return send(res, 400, { success: false, error: { message: 'Bad URL' } }); 
  }
  
  if (parts[0] !== 'items') return send(res, 404, { success: false, error: { message: 'Route not found' } });

  const id = parts[1];

  try {
    // GET /items
    if (req.method === 'GET' && parts.length === 1) {
      const items = await readAll();
      return send(res, 200, { success: true, data: items });
    }
    
    // POST /items
    if (req.method === 'POST' && parts.length === 1) {
      let body;
      try { 
        body = await readBody(req); 
      } catch { 
        return send(res, 400, { success: false, error: { message: 'Invalid JSON body' } }); 
      }
      const v = validateCreate(body);
      if (!v.valid) return send(res, 400, { success: false, error: { message: 'Validation error', details: v.errors } });
      
      const items = await readAll();
      const lastID = items.length > 0 ? Math.max(...items.map(i => i.id)) : 0;
      const item = { 
        id: lastID + 1, 
        name: body.name.trim(), 
        price: body.price, 
        size: String(body.size).toLowerCase() 
      };
      items.push(item);
      await writeAll(items);
      return send(res, 201, { success: true, data: item });
    }
    
    // GET /items/:id
    if (req.method === 'GET' && parts.length === 2) {
      const items = await readAll();
      const item = items.find(i => i.id === parseInt(id));
      if (!item) return send(res, 404, { success: false, error: { message: 'Item not found' } });
      return send(res, 200, { success: true, data: item });
    }
    
    // PUT /items/:id
    if (req.method === 'PUT' && parts.length === 2) {
      let update;
      try { 
        update = await readBody(req); 
      } catch { 
        return send(res, 400, { success: false, error: { message: 'Invalid JSON body' } }); 
      }
      const v = validateUpdate(update);
      if (!v.valid) return send(res, 400, { success: false, error: { message: 'Validation error', details: v.errors } });
      
      const items = await readAll();
      const idx = items.findIndex(i => i.id === parseInt(id));
      if (idx === -1) return send(res, 404, { success: false, error: { message: 'Item not found' } });
      
      const cur = items[idx];
      const next = { ...cur };
      if ('name' in update) next.name = update.name.trim();
      if ('price' in update) next.price = update.price;
      if ('size' in update) next.size = String(update.size).toLowerCase();
      items[idx] = next;
      await writeAll(items);
      return send(res, 200, { success: true, data: next });
    }
    
    // DELETE /items/:id
    if (req.method === 'DELETE' && parts.length === 2) {
      const items = await readAll();
      const idx = items.findIndex(i => i.id === parseInt(id));
      if (idx === -1) return send(res, 404, { success: false, error: { message: 'Item not found' } });
      
      const [removed] = items.splice(idx, 1);
      await writeAll(items);
      return send(res, 200, { success: true, data: removed });
    }

    return send(res, 404, { success: false, error: { message: 'Route not found' } });
  } catch (e) {
    console.error(e);
    return send(res, 500, { success: false, error: { message: 'Internal Server Error' } });
  }
});

server.listen(PORT, () => {
  console.log(`Item Collection API running on http://localhost:${PORT}`);
});
