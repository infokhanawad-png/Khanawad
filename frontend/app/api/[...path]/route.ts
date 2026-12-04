import service from "../../../service.mjs";

type RouteContext = { params: Promise<{ path: string[] }> };

// Forwards same-origin /api/* requests to the backend service over its raw
// HTTP dependency, so the browser always talks to one origin.
async function proxy(request: Request, context: RouteContext): Promise<Response> {
  const { api } = service.load();
  const { path } = await context.params;

  const incoming = new URL(request.url);
  const target = `/api/${path.map(encodeURIComponent).join("/")}${incoming.search}`;

  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("connection");
  headers.delete("content-length");

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const body = hasBody ? await request.arrayBuffer() : undefined;

  const response = await api.fetch(target, {
    method: request.method,
    headers,
    body,
    redirect: "follow",
  });

  return new Response(response.body, response);
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
