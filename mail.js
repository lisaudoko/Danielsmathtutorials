// Sends email through a Hostinger mailbox. Without one, on your own computer, it prints the message.
module.exports=({user,password,from,production})=>{
  if(user&&password){const smtp=require('nodemailer').createTransport({host:'smtp.hostinger.com',port:465,secure:true,auth:{user,pass:password},connectionTimeout:15000,socketTimeout:30000});
    return async(to,subject,text)=>{await smtp.sendMail({from:from||`Daniel Tutorial PEP <${user}>`,to,subject,text})}}
  return async(to,subject,text)=>{if(production)console.error('Email is not set up, so nothing was sent.');else console.log('Email not set up. Message would be:',text)};
};
