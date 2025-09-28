# SMS Alert Setup Guide

This guide will help you set up SMS text message alerts for the Vision Station Alignment System using Twilio.

## 📱 Prerequisites

1. **Twilio Account** - Sign up at [twilio.com](https://www.twilio.com)
2. **Phone Number** - A verified phone number to receive SMS
3. **Twilio Phone Number** - A Twilio phone number to send SMS from

## 🔧 Setup Steps

### 1. Create Twilio Account

1. Go to [twilio.com](https://www.twilio.com)
2. Sign up for a free account
3. Verify your phone number
4. Complete account setup

### 2. Get Twilio Credentials

1. Log into your Twilio Console
2. Go to **Account** → **API Keys & Tokens**
3. Copy your **Account SID** and **Auth Token**
4. Keep these credentials secure!

### 3. Purchase a Twilio Phone Number

1. In Twilio Console, go to **Phone Numbers** → **Manage** → **Buy a number**
2. Choose a phone number with SMS capabilities
3. Purchase the number (free trial includes $15 credit)
4. Copy the phone number (format: +1234567890)

### 4. Configure SMS in the App

1. Open the Vision Station Alignment System
2. Click the **SMS Settings** button (📱) in the Alert System panel
3. Enter your Twilio credentials:
   - **Account SID**: `ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
   - **Auth Token**: `your_auth_token_here`
   - **From Number**: `+1234567890` (your Twilio number)
4. Add phone numbers to receive alerts
5. Click **Save Settings**

### 5. Test SMS Functionality

1. In SMS Settings, enter a test phone number
2. Click **Send Test SMS**
3. Check your phone for the test message
4. Verify the message was received

## 💰 Pricing

- **Free Trial**: $15 credit included
- **SMS Cost**: ~$0.0075 per message in the US
- **Phone Number**: ~$1/month for US numbers

## 🔒 Security Notes

- **Never share** your Auth Token
- **Store credentials** securely
- **Use environment variables** in production
- **Rotate tokens** regularly

## 📋 Phone Number Format

Use international format for all phone numbers:
- **US**: `+1234567890`
- **UK**: `+441234567890`
- **International**: `+[country code][number]`

## 🚨 Alert Types Sent via SMS

- **Critical Alerts**: System errors, camera failures
- **High Priority Alerts**: Poor alignment quality, warnings
- **Test Messages**: Configuration verification

## 🛠️ Troubleshooting

### SMS Not Sending
1. Check Twilio credentials are correct
2. Verify phone number format
3. Check Twilio account balance
4. Review Twilio Console logs

### Invalid Phone Number
1. Use international format (+1234567890)
2. Remove spaces and dashes
3. Include country code

### Authentication Errors
1. Verify Account SID format
2. Check Auth Token is correct
3. Ensure account is active

## 📞 Support

- **Twilio Support**: [support.twilio.com](https://support.twilio.com)
- **Documentation**: [twilio.com/docs](https://www.twilio.com/docs)
- **Community**: [Stack Overflow](https://stackoverflow.com/questions/tagged/twilio)

## 🔄 Next Steps

1. **Configure multiple phone numbers** for team alerts
2. **Set up webhooks** for delivery status
3. **Implement rate limiting** for high-volume alerts
4. **Add message templates** for different alert types

---

**Note**: This setup uses Twilio's REST API directly from the browser. In production, consider using a backend service to keep credentials secure.
