import { fromIP, fromIP4, fromIP6, toIP, toIP4, toIP6, isIP, isIP6, isIP4, ipFamily } from '../lib/ip.js';

let ip6 = {
    short: 'fe80::102:304',
    long: 'fe80:0000:0000:0000:0000:0000:0102:0304',
    mid: 'fe80:0:0:0:0:0:102:304',
    mixed: '1:2:3:4:5:6:77.77.88.88',
    arr: [65152, 0, 0, 0, 0, 0, 258, 772],
    uint16: new Uint16Array([65152, 0, 0, 0, 0, 0, 258, 772]),
    uint16Mixed: new Uint16Array([1, 2, 3, 4, 5, 6, 19789, 22616]),
    view: new DataView(new Uint8Array([254, 128, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4]).buffer),
    viewMixed: new DataView(new Uint8Array([0, 1, 0, 2, 0, 3, 0, 4, 0, 5, 0, 6, 77, 77, 88, 88]).buffer)
};

let ip4 = {
    short: '127.0.0.1',
    short6: '::7f00:1',
    long: '0000:0000:0000:0000:0000:0000:7f00:0001',
    arr: [127, 0, 0, 1],
    uint16: new Uint16Array([0, 0, 0, 0, 0, 0, 32512, 1]),
    view: new DataView(new Uint8Array([127, 0, 0, 1]).buffer),
    view6: new DataView(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 127, 0, 0, 1]).buffer)
};

// ipv4-mapped ipv6
let mapped = {
    short: '::ffff:172.17.0.1',
    long: '0000:0000:0000:0000:0000:ffff:172.17.0.1',
    uint16: new Uint16Array([0, 0, 0, 0, 0, 65535, 44049, 1]),
    uint8: new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 172, 17, 0, 1]),
    view: new DataView(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 255, 255, 172, 17, 0, 1]).buffer)
};

describe('IP', () => {

    it('toIP', () => {
        // ip6
        expect(toIP(ip6.uint16)).to.equal(ip6.short);
        expect(toIP6(ip6.uint16)).to.equal(ip6.short);
        expect(toIP6(ip6.uint16, 0, true)).to.equal(ip6.long);
        expect(toIP(fromIP('::'))).to.equal('::');
        expect(toIP(fromIP('::1'))).to.equal('::1');
        expect(toIP(fromIP('1::'))).to.equal('1::');
        expect(toIP(ip6.viewMixed)).to.equal('1:2:3:4:5:6:4d4d:5858');
        expect(toIP(fromIP('fe80::1.2.3.4'))).to.equal(ip6.short);
        // ip4
        expect(toIP(ip4.arr)).to.equal(ip4.short);
        expect(toIP4(ip4.arr)).to.equal(ip4.short);
        expect(toIP6(ip4.uint16)).to.equal(ip4.short6);
        expect(toIP6(ip4.uint16, 0, true)).to.equal(ip4.long);
        expect(toIP(fromIP(ip4.short))).to.equal(ip4.short);
        // mapped
        expect(toIP(mapped.uint16)).to.equal(mapped.short);
        expect(toIP(mapped.uint8)).to.equal(mapped.short);
        expect(toIP6(mapped.uint16)).to.equal(mapped.short);
        expect(toIP6(mapped.uint8)).to.equal(mapped.short);
        expect(toIP6(mapped.uint16, 0, true)).to.equal(mapped.long);
        expect(toIP(fromIP(mapped.short))).to.equal(mapped.short);
        // canonical (RFC 5952)
        // https://datatracker.ietf.org/doc/html/rfc5952#section-4
        expect(toIP(fromIP('2001:0db8::0001'))).to.equal('2001:db8::1');
        expect(toIP(fromIP('2001:db8:0:0:0:0:2:1'))).to.equal('2001:db8::2:1');
        expect(toIP(fromIP('2001:db8:0:1:1:1:1:1'))).to.equal('2001:db8:0:1:1:1:1:1');
        expect(toIP(fromIP('2001:0:0:1:0:0:0:1'))).to.equal('2001:0:0:1::1');
        expect(toIP(fromIP('2001:db8:0:0:1:0:0:1'))).to.equal('2001:db8::1:0:0:1');
        expect(toIP(fromIP('::ffff:1.2.3.4'))).to.equal('::ffff:1.2.3.4');
        expect(toIP(fromIP('1:0:0:2:0:0:3:4'))).to.equal('1::2:0:0:3:4');
        expect(toIP(fromIP('2001:db8::1'))).to.equal('2001:db8::1');
        expect(toIP(fromIP('1:2:3:4:5:6:7:8'))).to.equal('1:2:3:4:5:6:7:8');
        expect(toIP(fromIP('fe80:0:0:0:0:0:0:1'))).to.equal('fe80::1');
        expect(toIP(fromIP('1:0:2:0:0:0:0:0'))).to.equal('1:0:2::');
    });

    it('fromIP', () => {
        // ip6
        expect(fromIP(ip6.short)).to.eql(ip6.view);
        expect(fromIP6(ip6.short)).to.eql(ip6.view);
        expect(fromIP6(ip6.long)).to.eql(ip6.view);
        expect(fromIP6(ip6.mid)).to.eql(ip6.view);
        expect(fromIP('::1')).to.eql(new DataView(new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]).buffer));
        expect(fromIP('1::')).to.eql(new DataView(new Uint8Array([0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).buffer));
        expect(fromIP(ip6.mixed)).to.eql(ip6.viewMixed);
        // ip4
        expect(fromIP(ip4.short)).to.eql(ip4.view);
        expect(fromIP(ip4.short6)).to.eql(ip4.view6);
        expect(fromIP4(ip4.short)).to.eql(ip4.view);
        expect(fromIP(ip4.long)).to.eql(ip4.view6);
        expect(fromIP(toIP6(ip4.uint16, 0, true))).to.eql(ip4.view6);
        // mapped
        expect(fromIP(mapped.short)).to.eql(mapped.view);
        expect(fromIP(mapped.long)).to.eql(mapped.view);
        expect(fromIP(toIP(mapped.uint16))).to.eql(mapped.view);
        expect(fromIP(toIP(mapped.uint8))).to.eql(mapped.view);
        expect(fromIP(toIP(mapped.view))).to.eql(mapped.view);
    });

    it('isIP', () => {
        expect(isIP('::')).to.equal(6);
        expect(isIP('::1')).to.equal(6);
        expect(isIP('1::')).to.equal(6);
        expect(isIP('::ff')).to.equal(6);
        expect(isIP(ip4.short)).to.equal(4);
        expect(isIP(ip4.short6)).to.equal(6);
        expect(isIP(ip4.long)).to.equal(6);
        expect(isIP(mapped.short)).to.equal(6);
        expect(isIP(mapped.long)).to.equal(6);
        expect(isIP('127.0.0.1')).to.equal(4);
        expect(isIP('0.0.0.0')).to.equal(4);
        expect(isIP('255.255.255.255')).to.equal(4);
        expect(isIP('10.0.0.256')).to.equal(0);
        expect(isIP('1')).to.equal(0);
        expect(isIP('0')).to.equal(0);
        expect(isIP()).to.equal(0);
        expect(isIP('::ffffff')).to.equal(0);
        expect(isIP(ip6.short)).to.equal(6);
        expect(isIP(ip6.long)).to.equal(6);
        expect(isIP(ip6.mid)).to.equal(6);
        expect(isIP(ip6.mixed)).to.equal(6);
    });

    it('ipFamily', () => {
        expect(ipFamily('::1')).to.equal('IPv6');
        expect(ipFamily(ip4.short6)).to.equal('IPv6');
        expect(ipFamily('0.0.0.0')).to.equal('IPv4');
        expect(ipFamily(ip4.short)).to.equal('IPv4');
        expect(ipFamily()).to.be.null;
        expect(ipFamily('1')).to.be.null;
    });

});
