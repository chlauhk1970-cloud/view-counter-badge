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

/**
 * The name of the counter to use.
 * Feel free to change this to a unique name for your own counter.
 */

// 在 fetch 函數內部，取得 page 參數
const params = readQueryParams(request);
const CounterName = params.page || 'Counter1';

export default {
  /**
   * Fetches the view count and generates an SVG badge.
   * @param request The incoming request.
   * @param env The environment variables.
   * @returns A response containing the SVG badge.
   */
  async fetch(request: WorkerRequest, env: Env): Promise<Response> {
      // 取得 URL 參數（包含 page）
      const params = readQueryParams(request);
      
      // 使用 page 參數作為計數器名稱，如果沒有則使用 'Counter1'
      const counterName = params.page || 'Counter1';
      
      // 讀取該計數器的當前值
      let count: number | null = await getCountFromD1(env, counterName);
      count = await stepCount(count, env, counterName);
      console.log('Count for', counterName, ':', count);
  
      // 生成 SVG 徽章
      const svgString = badgen({
          ...params,
          status: count.toString()
      });
  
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
 * Gets the current count from the ViewCounter.
 * @param env The environment variables.
 * @returns The current count, or null if it doesn't exist.
 */
const getCountFromD1 = async (env: Env, counterName: string): Promise<number | null> =>
    await env.ViewCounter.prepare('SELECT * FROM ViewCounter WHERE Name = ?1')
        .bind(counterName)
        .first('Value');

const stepCount = async (count: number | null, env: Env, counterName: string): Promise<number> => {
    if (!count) {
        await env.ViewCounter.prepare('INSERT INTO ViewCounter (Name, Value) VALUES (?1, 1)')
            .bind(counterName)
            .run();
    } else {
        await env.ViewCounter.prepare('UPDATE ViewCounter SET Value = Value + 1 WHERE Name = ?1')
            .bind(counterName)
            .run();
    }
    return (count || 0) + 1;
};

/**
 * Increments the count and updates the ViewCounter.
 * @param count The current count.
 * @param env The environment variables.
 * @returns The new count.
 */
const stepCount = async (count: number | null, env: Env): Promise<number> => {
  // If the value is null, insert a new record
  if (!count) {
    const result = await env.ViewCounter.prepare(
      'INSERT INTO ViewCounter (Name, Value) VALUES (?1, 1)'
    )
      .bind(CounterName)
      .run();

    console.log('Insert result', result);
  } else {
    // Step the count in the database
    const result = await env.ViewCounter.prepare(
      'UPDATE ViewCounter SET Value = (SELECT Value FROM ViewCounter WHERE Name = ?1) + 1 WHERE Name = ?1'
    )
      .bind(CounterName)
      .run();

    console.log('Update result', result);
  }

  return (count || 0) + 1;
};

/**
 * Reads the query parameters from the request.
 * @param request The incoming request.
 * @returns The query parameters.
 */
const readQueryParams: (
  request: WorkerRequest
) => {
  label: string;
  labelColor: string;
  color: string;
  style: StyleOption;
  scale: number;
} = request => {
  const { searchParams } = new URL(request.url);
  return {
    label: searchParams.get('label') || 'Views',
    labelColor: searchParams.get('labelColor') || '555',
    color: searchParams.get('color') || 'blue',
    style: searchParams.get('style') === 'classic' ? 'classic' : 'flat',
    scale: parseFloat(searchParams.get('scale') || '1')
  };
};
