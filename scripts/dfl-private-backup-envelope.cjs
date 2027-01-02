'use strict';
// Local encryption envelope only. Never upload plaintext or obtain production secrets.
const fs=require("node:fs"),crypto=require("node:crypto"),zlib=require("node:zlib");
const MAGIC=Buffer.from("DFLBKP01"),MAGIC_GZ=Buffer.from("DFLBKP02"),MAX=64*1024*1024;
function keyFromEnv(env=process.env){const hex=env.DFL_PRIVATE_BACKUP_KEY||"";if(!/^[a-fA-F0-9]{64}$/.test(hex))throw Error("BACKUP_KEY_INVALID");return Buffer.from(hex,"hex")}
function encrypt(data,key){if(!Buffer.isBuffer(data)||!data.length||data.length>MAX||key.length!==32)throw Error("BACKUP_INPUT_INVALID");const compressed=zlib.gzipSync(data,{level:zlib.constants.Z_DEFAULT_COMPRESSION}),payload=compressed.length<data.length?compressed:data,header=compressed.length<data.length?MAGIC_GZ:MAGIC,nonce=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key,nonce);cipher.setAAD(header);const ciphertext=Buffer.concat([cipher.update(payload),cipher.final()]);return Buffer.concat([header,nonce,cipher.getAuthTag(),ciphertext])}
function decrypt(data,key){if(!Buffer.isBuffer(data)||data.length<=36||data.length>MAX+36||key.length!==32)throw Error("BACKUP_ENVELOPE_INVALID");const header=data.subarray(0,8),isGz=header.equals(MAGIC_GZ);if(!isGz&&!header.equals(MAGIC))throw Error("BACKUP_ENVELOPE_INVALID");const decipher=crypto.createDecipheriv("aes-256-gcm",key,data.subarray(8,20));decipher.setAAD(header);decipher.setAuthTag(data.subarray(20,36));const plain=Buffer.concat([decipher.update(data.subarray(36)),decipher.final()]);return isGz?zlib.gunzipSync(plain,{maxOutputLength:MAX}):plain}
function readBounded(file,max){const stat=fs.statSync(file);if(!stat.isFile()||stat.size>max||stat.size===0)throw Error("BACKUP_INPUT_INVALID");const bytes=fs.readFileSync(file);if(bytes.length!==stat.size)throw Error("BACKUP_INPUT_CHANGED");return bytes}
function writeExclusive(output,result){const temp=output+".partial-"+crypto.randomBytes(8).toString("hex");let fd;
 try{fd=fs.openSync(temp,"wx",0o600);fs.writeFileSync(fd,result);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.linkSync(temp,output)}
 finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp)}catch{}}
 }
function main(args=process.argv.slice(2)){const [mode,input,output]=args;if(!["encrypt","decrypt"].includes(mode)||!input||!output||args.length!==3)throw Error("BACKUP_USAGE");const key=keyFromEnv();try{const data=readBounded(input,mode==="encrypt"?MAX:MAX+36),result=mode==="encrypt"?encrypt(data,key):decrypt(data,key);if(mode==="encrypt"&&!decrypt(result,key).equals(data))throw Error("BACKUP_VERIFY_FAILED");writeExclusive(output,result);console.log(mode==="encrypt"?"DFL_BACKUP_ENVELOPE_OK":"DFL_BACKUP_RESTORE_OK",result.length)}finally{key.fill(0)}}
module.exports={encrypt,decrypt,keyFromEnv,readBounded,writeExclusive,MAX};
if(require.main===module)try{main()}catch{console.error("DFL_BACKUP_OPERATION_FAILED");process.exitCode=1}
