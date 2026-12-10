import { type ArgumentsHost, ForbiddenException, Logger } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter.js';

// A fake ArgumentsHost: just enough of a request and a response for the filter.
function fakeHost() {
  const res = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res); // res.status(...).json(...)
  const req = { method: 'GET', url: '/post/1' };
  const host = {
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  } as unknown as ArgumentsHost;
  return { host, res };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  it('keeps the status and message of an HttpException', () => {
    const { host, res } = fakeHost();
    filter.catch(new ForbiddenException(), host);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({
      statusCode: 403,
      error: 'Forbidden',
      message: 'Forbidden',
      path: '/post/1',
    });
  });

  it('turns anything else into a 500 that gives nothing away, and logs it', () => {
    const log = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => {});
    const { host, res } = fakeHost();
    filter.catch(new Error('password column missing'), host);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Internal server error',
      path: '/post/1',
    });
    expect(log).toHaveBeenCalled();
  });
});
