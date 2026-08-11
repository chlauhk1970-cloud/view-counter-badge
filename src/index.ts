import { StyleOption, badgen } from 'badgen';
import {
  Request as WorkerRequest,
  D1Database,
  ExecutionContext
} from '@cloudflare/workers-types/experimental';

/**
 * Environment variables type definition.
 */
export interface Env {
  ViewCounter: D1Database;
}

export default {
  /**
   * Fetches the view count and generates an SVG badge.
   * @param request The incoming request.
   * @param env The environment variables.
   * @returns A response containing the SVG badge.
   */
  async fetch(request: WorkerRequest, env: Env): Promise<Response> {
    // 1. 讀取 URL 中的查詢參數 (包含 page, label, color 等)
    const params = readQueryParams(request);
    
    // 2. 從 page 參數取得計數器名稱，若無則使用預設值 'Counter1'
    const counterName = params.page || 'Counter1';
    
    // 3. 從 D1 資料庫取得該計數器的當前值
    let count: number | null = await getCountFromD1(env, counterName);
    
    // 4. 將計數器 +1 並更新資料庫
    count = await stepCount(count, env, counterName);
    
    // 5. 使用 badgen 生成 SVG 徽章
    const svgString = badgen({
      ...params,
      status: count.toString()
    });

    // 6. 回傳 SVG 圖片
    return new Response(svgString, {
      headers: {
        'content-type': 'image/svg+xml;charset=utf-8',
        'access-control-allow-origin': '*',
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0'
      }
    });
  }
};

/**
 * Gets the current count from the ViewCounter for a given counter name.
 * @param env The environment variables.
 * @param counterName The name of the counter (derived from the page parameter).
 * @returns The current count, or null if it doesn't exist.
 */
const getCountFromD1 = async (env: Env, counterName: string): Promise<number | null> =>
  await env.ViewCounter.prepare('SELECT * FROM ViewCounter WHERE Name = ?1')
    .bind(counterName)
    .first('Value');

/**
 * Increments the count and updates the ViewCounter.
 * @param count The current count (null if it doesn't exist).
 * @param env The environment variables.
 * @param counterName The name of the counter.
 * @returns The new count.
 */
const stepCount = async (count: number | null, env: Env, counterName: string): Promise<number> => {
  // 如果該計數器不存在，則新增一筆記錄，Value 設為 1
  if (count === null) {
    await env.ViewCounter.prepare(
      'INSERT INTO ViewCounter (Name, Value) VALUES (?1, 1)'
    )
      .bind(counterName)
      .run();
    return 1;
  } 
  
  // 否則，將 Value 欄位加 1
  await env.ViewCounter.prepare(
    'UPDATE ViewCounter SET Value = Value + 1 WHERE Name = ?1'
  )
    .bind(counterName)
    .run();
  
  return count + 1;
};

/**
 * Reads the query parameters from the request.
 * @param request The incoming request.
 * @returns The query parameters, including the page identifier.
 */
const readQueryParams: (
  request: WorkerRequest
) => {
  page: string | null;
  label: string;
  labelColor: string;
  color: string;
  style: StyleOption;
  scale: number;
} = request => {
  const { searchParams } = new URL(request.url);
  return {
    page: searchParams.get('page'),            // 取得 page 參數
    label: searchParams.get('label') || 'Views',
    labelColor: searchParams.get('labelColor') || '555',
    color: searchParams.get('color') || 'blue',
    style: searchParams.get('style') === 'classic' ? 'classic' : 'flat',
    scale: parseFloat(searchParams.get('scale') || '1')
  };
};
