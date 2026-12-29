// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parseCode,qrSvg} from '../public/patient-qr.js';

// Reference matrices independently encoded with ReportLab QRCode(2, M),
// alphanumeric WN1: + uppercase compact identifier, mask 0, row-major bits.
const reference={
 '123e4567-e89b-42d3-a456-426614174000':'93d523345580870c981fd05ad9762c75e0714da8c288913260b6e9f1305ee9ce',
 'f2046471-a751-4536-bb3c-a2fa78a26e67':'c6022db46bee777c31975b20032565cb91bacb06bf5fb36e4e3ed397910d7005',
 '201794c7-95c0-41a4-98cc-ea59c6de6390':'bf1be5132182a77cf4bf95bd5497ed95fda234c57f371247110d1a2a1dd98d3d'
};
test('the SVG matches independent QR matrices and leaves four blank modules on each side',()=>{
 for(const [id,expected] of Object.entries(reference)){
  const svg=qrSvg(id),bits=Array(625).fill('0');
  assert.match(svg,/viewBox="0 0 33 33"/);
  for(const [,x,y] of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)){
   assert.ok(x>=4&&x<=28&&y>=4&&y<=28);bits[(y-4)*25+(x-4)]='1';
  }
  assert.equal(createHash('sha256').update(bits.join('')).digest('hex'),expected);
  const code=id.replaceAll('-','').toUpperCase();
  for(const input of [id,code,'WN1:'+code,'wn1:'+id])assert.equal(parseCode(input),id);
 }
});
test('ignore third-party links, markup, malformed identifiers and unsupported code versions',()=>{
 const id=Object.keys(reference)[0];
 for(const input of ['WN2:'+id,'https://invalid.example/'+id,'<svg onload="alert(1)">',null,'00000000-0000-0000-0000-000000000000',id+'abc']){
  assert.equal(parseCode(input),'');assert.equal(qrSvg(input),'');
 }
});
