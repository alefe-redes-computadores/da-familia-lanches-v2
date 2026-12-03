'use strict';
// Local encryption envelope only. Never upload plaintext or obtain production secrets.
const fs=require("node:fs"),crypto=require("node:crypto");
const MAGIC=Buffer.from("DFLBKP01"),MAX=64*1024*1024;
function keyFromEnv(env=process.env){const hex=env.DFL_PRIVATE_BACKUP_KEY||"";if(!/^[a-fA-F0-9]{64}$/.test(hex))throw Error("BACKUP_KEY_INVALID");return Buffer.from(hex,"hex")}
function encrypt(data,key){if(!Buffer.isBuffer(data)||!data.length||data.length>MAX||key.length!==32)throw Error("BACKUP_INPUT_INVALID");const nonce=crypto.randomBytes(12),cipher=crypto.createCipheriv("aes-256-gcm",key,nonce);cipher.setAAD(MAGIC);const ciphertext=Buffer.concat([cipher.update(data),cipher.final()]);return Buffer.concat([MAGIC,nonce,cipher.getAuthTag(),ciphertext])}
function decrypt(data,key){if(!Buffer.isBuffer(data)||data.length<=36||data.length>MAX+36||key.length!==32||!data.subarray(0,8).equals(MAGIC))throw Error("BACKUP_ENVELOPE_INVALID");const decipher=crypto.createDecipheriv("aes-256-gcm",key,data.subarray(8,20));decipher.setAAD(MAGIC);decipher.setAuthTag(data.subarray(20,36));return Buffer.concat([decipher.update(data.subarray(36)),decipher.final()])}
function readBounded(file,max){const stat=fs.statSync(file);if(!stat.isFile()||stat.size>max||stat.size===0)throw Error("BACKUP_INPUT_INVALID");const bytes=fs.readFileSync(file);if(bytes.length!==stat.size)throw Error("BACKUP_INPUT_CHANGED");return bytes}
function writeExclusive(output,result){const temp=output+".partial-"+crypto.randomBytes(8).toString("hex");let fd;
 try{fd=fs.openSync(temp,"wx",0o600);fs.writeFileSync(fd,result);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;fs.linkSync(temp,output)}
 finally{if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp)}catch{}}
 }
function main(args=process.argv.slice(2)){const [mode,input,output]=args;if(!["encrypt","decrypt"].includes(mode)||!input||!output||args.length!==3)throw Error("BACKUP_USAGE");const key=keyFromEnv();try{const data=readBounded(input,mode==="encrypt"?MAX:MAX+36),result=mode==="encrypt"?encrypt(data,key):decrypt(data,key);if(mode==="encrypt"&&!decrypt(result,key).equals(data))throw Error("BACKUP_VERIFY_FAILED");writeExclusive(output,result);console.log(mode==="encrypt"?"DFL_BACKUP_ENVELOPE_OK":"DFL_BACKUP_RESTORE_OK",result.length)}finally{key.fill(0)}}
module.exports={encrypt,decrypt,keyFromEnv,readBounded,writeExclusive,MAX};
if(require.main===module)try{main()}catch{console.error("DFL_BACKUP_OPERATION_FAILED");process.exitCode=1}
