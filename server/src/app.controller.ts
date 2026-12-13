import { All, Controller, Get, Inject, Req, Res, UnauthorizedException } from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { installer } from './installer';
import { MailService } from './mail.service';
import { buildMcpServer } from './mcp.tools';

@Controller()
export class AppController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  @Get('health')
  health() {
    return { ok: true };
  }

  /** Public: client scripts only, no data and no tokens. */
  @Get('install.mjs')
  install(@Req() req: Request, @Res() res: Response) {
    const host = String(req.headers.host ?? '');
    if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) {
      res.status(400).end();
      return;
    }
    const local = /^(127\.0\.0\.1|localhost)(:|$)/.test(host);
    res.type('text/javascript').send(installer(`${local ? 'http' : 'https'}://${host}`));
  }

  @Get('inbox/count')
  count(@Req() req: Request) {
    return this.mail.unread(this.me(req));
  }

  /** Stateless streamable HTTP: a fresh MCP server per request, bound to the token owner. */
  @All('mcp')
  async mcp(@Req() req: Request, @Res() res: Response) {
    const me = this.me(req);
    if (req.method !== 'POST') {
      res.status(405).set('Allow', 'POST').end();
      return;
    }
    const server = buildMcpServer(this.mail, me);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => void server.close());
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  private me(req: Request): string {
    const address = this.auth.addressFor(req.headers.authorization);
    if (!address) throw new UnauthorizedException();
    return address;
  }
}
