import React, { useEffect, useState, useRef } from 'react';
import {
    Paper, Typography, Box, CircularProgress,
    ToggleButton, ToggleButtonGroup, Fade, Slider, Divider
} from '@mui/material';
import BoltIcon from '@mui/icons-material/Bolt';
import BatteryChargingFullIcon from '@mui/icons-material/BatteryChargingFull';
import BatterySaverIcon from '@mui/icons-material/BatterySaver';
import SpeedIcon from '@mui/icons-material/Speed';

import { useBLE, useVenusData } from '../../contexts/BLEContext';
import { ConnectionState } from '../../lib/BLEConnectionManager';
import { COMMAND_ID } from "../../lib/VenusConst.ts";
import { useT, type StringKey } from '../../i18n/i18n';
import { DischargePowerLimitControlPayload } from '../../lib/payloads/DischargePowerLimitControlPayload';
import { ChargePowerLimitControlPayload } from '../../lib/payloads/ChargePowerLimitControlPayload';
import { DevicePowerClassControlPayload, DEVICE_POWER_CLASS_BY_CODE, DEVICE_POWER_CLASS_OPTIONS } from '../../lib/payloads/DevicePowerClassControlPayload';

interface PowerLimitControlProps {
    title: string;
    icon: React.ReactNode;
    serverValue?: number;
    isConnected: boolean;
    options: number[];
    onSendCommand: (value: number) => Promise<void>;
}

const POWER_STEP = 50;

const PowerLimitControl = ({ title, icon, serverValue, isConnected, options, onSendCommand }: PowerLimitControlProps) => {
    const t = useT();
    const [pendingValue, setPendingValue] = useState<number | null>(null);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const isPending = pendingValue !== null && pendingValue !== serverValue;
    const displayValue = isPending ? pendingValue : (serverValue ?? null);

    useEffect(() => {
        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, []);

    // Value while the thumb is being dragged; nothing is sent until the drag is released.
    const [dragValue, setDragValue] = useState<number | null>(null);
    const max = Math.max(...options);
    const sliderValue = dragValue ?? displayValue ?? 0;

    const handleCommit = async (newVal: number) => {
        setDragValue(null);
        if (!isConnected || isPending || newVal === serverValue) return;

        setPendingValue(newVal);

        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
            setPendingValue(null);
        }, 7500);

        try {
            await onSendCommand(newVal);
        } catch (err) {
            console.error(`Failed to set ${title} limit`, err);
            setPendingValue(null);
        }
    };

    return (
        <Box width="100%" textAlign="center" sx={{ py: 2 }}>
            <Box display="flex" alignItems="center" justifyContent="center" gap={1} mb={2}>
                {icon}
                <Typography variant="subtitle1" fontWeight="bold">{title}</Typography>
            </Box>

            {serverValue === undefined ? (
                <Box textAlign="center" height="60px" display="flex" flexDirection="column" justifyContent="center" alignItems="center">
                    <CircularProgress size={24} />
                    <Typography variant="caption" display="block" mt={1}>{t('common.syncing')}</Typography>
                </Box>
            ) : (
                <>
                    <Typography variant="h5" fontWeight="bold" color="primary">{sliderValue} W</Typography>

                    <Box sx={{ px: 1.5 }}>
                        <Slider
                            value={sliderValue}
                            min={0}
                            max={max}
                            step={POWER_STEP}
                            marks={[{ value: 0, label: '0' }, { value: max, label: `${max} W` }]}
                            disabled={!isConnected || isPending}
                            onChange={(_, v) => setDragValue(v as number)}
                            onChangeCommitted={(_, v) => void handleCommit(v as number)}
                            aria-label={title}
                        />
                    </Box>

                    <Box height={24} display="flex" justifyContent="center" alignItems="center">
                        {isPending && (
                            <Fade in={true}>
                                <Box display="flex" alignItems="center" gap={1}>
                                    <CircularProgress size={16} color="inherit" />
                                    <Typography variant="caption">{t('common.updating')}</Typography>
                                </Box>
                            </Fade>
                        )}
                    </Box>

                </>
            )}
        </Box>
    );
};

interface DevicePowerClassControlProps {
    isConnected: boolean;
    options: number[];
    noteKey: StringKey;
    // Active class as reported by the device.
    deviceValue?: number;
    onSendCommand: (value: number) => Promise<void>;
}

// Shows the class the device reports; a click is shown ahead of it until the device had time to
// confirm it.
const DevicePowerClassControl = ({ isConnected, options, noteKey, deviceValue, onSendCommand }: DevicePowerClassControlProps) => {
    const t = useT();
    const [selected, setSelected] = useState<number | null>(null);
    const [isPending, setIsPending] = useState(false);
    const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        return () => {
            if (timeoutRef.current) clearTimeout(timeoutRef.current);
        };
    }, []);

    const active = selected ?? deviceValue ?? null;

    const handleChange = async (_: React.MouseEvent<HTMLElement>, newVal: number | null) => {
        if (newVal === null || !isConnected || isPending) return;
        setSelected(newVal);
        setIsPending(true);
        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => setSelected(null), 7500);
        try {
            await onSendCommand(newVal);
        } catch (err) {
            console.error('Failed to set device power class', err);
            setSelected(null);
        } finally {
            setIsPending(false);
        }
    };

    return (
        <Box width="100%" textAlign="center" sx={{ py: 2 }}>
            <Box display="flex" alignItems="center" justifyContent="center" gap={1} mb={2}>
                <SpeedIcon color="action" />
                <Typography variant="subtitle1" fontWeight="bold">{t('powerLimits.deviceClass')}</Typography>
            </Box>

            <ToggleButtonGroup
                value={active}
                exclusive
                onChange={handleChange}
                disabled={!isConnected || isPending}
                fullWidth
                color="primary"
                sx={{
                    mb: 1,
                    // Solid fill so the active class is visible at a glance, also while disabled.
                    '& .MuiToggleButton-root.Mui-selected, & .MuiToggleButton-root.Mui-selected:hover, & .MuiToggleButton-root.Mui-selected.Mui-disabled': {
                        bgcolor: 'primary.main',
                        color: 'primary.contrastText',
                    },
                }}
            >
                {options.map(opt => (
                    <ToggleButton key={opt} value={opt} sx={{ py: 1.5, fontWeight: 'bold' }}>
                        {opt} W
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>

            <Typography variant="caption" color="text.secondary" display="block" mt={1}>
                {t(noteKey)}
            </Typography>
        </Box>
    );
};

interface Props {
    dischargeOptions?: number[];
    chargeOptions?: number[];
    // Device power class choices (BLE cmd 0x15). The functional set is model-specific (read out of
    // each Control firmware's 0x15 handler): Venus A 800/1200/1500, Venus D 800/2200/2500,
    // Venus E 3.0 600/800/2500 - every other value the handler silently ignores. Each view passes
    // its own list; the default is only a fallback.
    powerClassOptions?: number[];
    // i18n key for the note under the power-class buttons, so a view can explain its own classes
    // (e.g. the Venus E 3.0's 600 W option).
    deviceClassNoteKey?: StringKey;
    // The free discharge limit (BLE cmd 0x17). On the Venus E 3.0 the firmware governs discharge
    // through the power class only - the max-discharge register the app reads (config+4) is written
    // by the power-class path, never by a free discharge command - so a value set here just reverts.
    // Its view hides the control; discharge is set via the power class instead.
    showDischargeLimit?: boolean;
}

export const PowerLimitsWidget = ({
  dischargeOptions = [800, 1200],
  chargeOptions = [600, 1200],
  powerClassOptions = [...DEVICE_POWER_CLASS_OPTIONS],
  showDischargeLimit = true,
  deviceClassNoteKey = 'powerLimits.deviceClassNote',
}: Props) => {
    const t = useT();
    const { sendPacket, connectionState, pollState } = useBLE();
    const isConnected = connectionState === ConnectionState.CONNECTED;

    const stateData = useVenusData(COMMAND_ID.STATE);

    const serverDischarge = stateData?.attributes.DischargePowerLimit;
    const serverCharge = stateData?.attributes.ChargePowerLimit;
    const powerClassCode = stateData?.attributes.PowerClass;
    const serverPowerClass = powerClassCode === undefined ? undefined : DEVICE_POWER_CLASS_BY_CODE[powerClassCode];

    const setDischargeLimit = async (value: number) => {
        const payload = new DischargePowerLimitControlPayload(value);
        await sendPacket(COMMAND_ID.DISCHARGE_POWER_LIMIT_CONTROL, payload.toBytes());
        pollState();
    };

    const setChargeLimit = async (value: number) => {
        const payload = new ChargePowerLimitControlPayload(value);
        await sendPacket(COMMAND_ID.CHARGE_POWER_LIMIT_CONTROL, payload.toBytes());
        pollState();
    };

    const setDevicePowerClass = async (value: number) => {
        const payload = new DevicePowerClassControlPayload(value);
        await sendPacket(COMMAND_ID.DEVICE_POWER_CLASS_CONTROL, payload.toBytes());
        pollState();
    };

    return (
        <Paper elevation={3} sx={{ p: 0, height: '100%', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
            <Box sx={{ p: 2, minHeight: '72px', bgcolor: 'secondary.dark', color: 'secondary.contrastText', display: 'flex', alignItems: 'center', gap: 1 }}>
                <BoltIcon />
                <Typography variant="h6" fontWeight="bold" lineHeight={1.2}>
                    {t('powerLimits.title')}
                </Typography>
            </Box>

            <Box sx={{ p: 2, flexGrow: 1, display: 'flex', flexDirection: 'column' }}>
                {!isConnected ? (
                    <Box display="flex" flexGrow={1} alignItems="center" justifyContent="center">
                        <Typography variant="body2" color="text.secondary">{t('state.waitingConnection')}</Typography>
                    </Box>
                ) : (
                    <>
                        {showDischargeLimit && (
                            <>
                                <PowerLimitControl
                                    title={t('powerLimits.discharge')}
                                    icon={<BatterySaverIcon color="action" />}
                                    serverValue={serverDischarge}
                                    isConnected={isConnected}
                                    options={dischargeOptions}
                                    onSendCommand={setDischargeLimit}
                                />

                                <Divider sx={{ my: 1 }} />
                            </>
                        )}

                        <PowerLimitControl
                            title={t('powerLimits.charge')}
                            icon={<BatteryChargingFullIcon color="action" />}
                            serverValue={serverCharge}
                            isConnected={isConnected}
                            options={chargeOptions}
                            onSendCommand={setChargeLimit}
                        />

                        <Divider sx={{ my: 1 }} />

                        <DevicePowerClassControl
                            isConnected={isConnected}
                            options={powerClassOptions}
                            noteKey={deviceClassNoteKey}
                            deviceValue={serverPowerClass}
                            onSendCommand={setDevicePowerClass}
                        />

                        <Box mt="auto" pt={2} textAlign="center">
                            <Typography variant="caption" color="text.secondary">
                                {t('powerLimits.regulations1')}
                            </Typography>
                        </Box>
                    </>
                )}
            </Box>
        </Paper>
    );
};
