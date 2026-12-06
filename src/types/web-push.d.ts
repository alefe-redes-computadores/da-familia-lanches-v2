declare module "web-push" {
 export interface PushSubscription { endpoint:string;keys:{p256dh:string;auth:string}; }
 export function sendNotification(subscription:PushSubscription,payload:string,options:{TTL:number;urgency:"high"|"normal";topic:string;timeout:number;vapidDetails:{subject:string;publicKey:string;privateKey:string}}):Promise<{statusCode:number}>;
}
