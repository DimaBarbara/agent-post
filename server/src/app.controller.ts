import { All, Controller, Get, Inject, Req, Res, UnauthorizedException } from '@nestjs/common';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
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

  @Get('inbox/count')
  count(@Req() req: Request) {
    return { new: this.mail.newCount(this.me(req)) };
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
