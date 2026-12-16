// LOCAL DEV ONLY. Some home networks fail to resolve Neon hostnames. This makes Node's fetch look hostnames up
// through public DNS (8.8.8.8 / 1.1.1.1), falling back to the system resolver. Vercel does not use this file.
import dns from "node:dns";
import { Agent, setGlobalDispatcher } from "undici";

const resolver = new dns.Resolver();
resolver.setServers(["8.8.8.8", "1.1.1.1"]);

function lookup(hostname, opts, cb) {
  resolver.resolve4(hostname, (err, addrs) => {
    if (err || !addrs?.length) return dns.lookup(hostname, opts, cb);
    if (opts && opts.all) cb(null, addrs.map((address) => ({ address, family: 4 })));
    else cb(null, addrs[0], 4);
  });
}

setGlobalDispatcher(new Agent({ connect: { lookup } }));
