/**
 * guard.test.mjs —— 本机来源校验四条（阿衡指定的四条 + 端口/IPv6 细节）
 */
import { localGuard, hostnameOf, isLocal } from '../lib/guard.mjs';

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? '  PASS ' : '  FAIL ') + name + ' ' + detail); };
const req = (headers) => new Request('http://127.0.0.1:3099/api/state', { headers });

check('hostnameOf 剥端口', hostnameOf('127.0.0.1:3099') === '127.0.0.1', hostnameOf('127.0.0.1:3099'));
check('hostnameOf IPv6 带端口', hostnameOf('[::1]:3099') === '[::1]', hostnameOf('[::1]:3099'));
check('hostnameOf Origin URL', hostnameOf('http://localhost:14244') === 'localhost', hostnameOf('http://localhost:14244'));

check('本机放行（无 Origin）', localGuard(req({ host: '127.0.0.1:3099' })) === null);
check('localhost 放行', localGuard(req({ host: 'localhost:3099' })) === null);
check('[::1] 放行', localGuard(req({ host: '[::1]:3099' })) === null);
check('本机 + 本机 Origin 放行', localGuard(req({ host: '127.0.0.1:3099', origin: 'http://localhost:3099' })) === null);

const fakeHost = localGuard(req({ host: 'evil.example' }));
check('伪造 Host → 403', fakeHost && fakeHost.status === 403, 'status=' + (fakeHost && fakeHost.status));

const fakeOrigin = localGuard(req({ host: '127.0.0.1:3099', origin: 'https://evil.example' }));
check('伪造 Origin → 403', fakeOrigin && fakeOrigin.status === 403, 'status=' + (fakeOrigin && fakeOrigin.status));

const rebinding = localGuard(req({ host: 'attacker.local', origin: 'http://attacker.local:3099' }));
check('DNS rebinding 形态 → 403', rebinding && rebinding.status === 403);

check('Host 缺失放行（裸 socket / Lua 桥）', localGuard(req({})) === null);
check('isLocal 反例', !isLocal('192.168.1.10') && !isLocal('10.0.0.1'), 'ok');

const bad = results.filter((ok) => !ok).length;
console.log('\n结果: ' + (results.length - bad) + '/' + results.length + ' 通过');
process.exit(bad ? 1 : 0);
