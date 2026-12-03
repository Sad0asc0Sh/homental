import { offlineResponse } from '@homental/shared';

export const dynamic = 'force-static';

export function GET() {
  return offlineResponse('partners');
}
