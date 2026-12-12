export interface Business { id:string; name:string; categories:string[]; city:string; uf:string; address:string; phone:string; whatsapp:string; website:string; description:string; keywords:string[]; products:string[]; services:string[]; source:string; reference:string; notes:string; verified:boolean; published:boolean; }
export interface BusinessRepository { list(): Promise<Business[]> }
