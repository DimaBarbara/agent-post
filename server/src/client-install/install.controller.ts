import { BadRequestException, Controller, Get, Header, Headers } from '@nestjs/common';
import { installer } from './installer';

/** Public: client scripts only, no data and no tokens. */
@Controller()
export class InstallController {
  @Get('install.mjs')
  @Header('content-type', 'text/javascript; charset=utf-8')
  install(@Headers('host') host = '') {
    if (!/^[a-z0-9.-]+(:\d+)?$/i.test(host)) throw new BadRequestException();
    const local = /^(127\.0\.0\.1|localhost)(:|$)/.test(host);
    return installer(`${local ? 'http' : 'https'}://${host}`);
  }
}
